import { describe, expect, it } from "vitest";
import { parseQuest } from "./definition";
import type { Quest, Step } from "./definition";
import { createQuestLog } from "./log";
import type { Change, QuestEvent, QuestProgress, QuestStatus } from "./log";

type CountedEvent = Extract<
  QuestEvent,
  { kind: "item_collected" | "item_delivered" | "enemy_defeated" }
>;

/** A closing step so the step under test is not the last one. */
const afterwards = { type: "talk", npc: "afterwards_npc" };

function quest(id: string, steps: object[], rest: object = {}): Quest {
  return parseQuest({ id, steps, ...rest });
}

/** A log over the quests with those in start already started. */
function startedLog(quests: Quest[], ...start: string[]) {
  const log = createQuestLog(quests);
  for (const id of start) {
    log.start(id);
  }
  return log;
}

const missingHat = parseQuest({
  id: "missing_hat",
  giver: "grandma_hedgehog",
  title: { en: "The Missing Hat", sv: "Den försvunna hatten" },
  steps: [
    { type: "goto", target: "meadow", icon: "footsteps" },
    { type: "collect", item: "grandmas_hat", count: 1, icon: "hat" },
    { type: "talk", npc: "grandma_hedgehog", icon: "speech" },
  ],
  reward: { sticker: "hat_hero", item: "cookie" },
});

const berryPie = parseQuest({
  id: "berry_pie",
  giver: "baker_badger",
  title: { en: "Berry Pie", sv: "Bärpaj" },
  steps: [
    { type: "collect", item: "berry", count: 5, icon: "berry" },
    { type: "talk", npc: "baker_badger", icon: "speech" },
  ],
  reward: { sticker: "pie_helper", item: "cookie" },
});

const toMeadow: QuestEvent = { kind: "entered_area", id: "meadow" };
const hatFound: QuestEvent = { kind: "item_collected", id: "grandmas_hat" };
const grandma: QuestEvent = { kind: "talked_to", id: "grandma_hedgehog" };

describe("handle", () => {
  const allKinds: QuestEvent["kind"][] = [
    "talked_to",
    "entered_area",
    "item_collected",
    "item_delivered",
    "befriended",
    "hidden_found",
    "puzzle_solved",
    "enemy_defeated",
    "room_cleared",
  ];

  it.each<{ step: Partial<Step>; right: QuestEvent }>([
    {
      step: { type: "talk", npc: "mole" },
      right: { kind: "talked_to", id: "mole" },
    },
    {
      step: { type: "goto", target: "meadow" },
      right: { kind: "entered_area", id: "meadow" },
    },
    {
      step: { type: "collect", item: "berry" },
      right: { kind: "item_collected", id: "berry" },
    },
    {
      step: { type: "deliver", item: "plank", npc: "beaver" },
      right: { kind: "item_delivered", id: "plank", to: "beaver" },
    },
    {
      step: { type: "befriend", critter: "firefly" },
      right: { kind: "befriended", id: "firefly" },
    },
    {
      step: { type: "find", target: "lost_key" },
      right: { kind: "hidden_found", id: "lost_key" },
    },
    {
      step: { type: "puzzle", room: "mirror_room" },
      right: { kind: "puzzle_solved", id: "mirror_room" },
    },
    {
      step: { type: "defeat", enemy: "sulky_slime" },
      right: { kind: "enemy_defeated", id: "sulky_slime" },
    },
    {
      step: { type: "clear", room: "cellar" },
      right: { kind: "room_cleared", id: "cellar" },
    },
  ])(
    "advances a $step.type step on its own event with its own id and on no other",
    ({ step, right }) => {
      const log = startedLog([quest("q", [step, afterwards])], "q");

      const wrong: QuestEvent[] = [
        ...allKinds
          .filter((kind) => kind !== right.kind)
          .map((kind) => ({ kind, id: right.id, to: "beaver" })),
        { ...right, id: "something_else" },
      ];
      for (const event of wrong) {
        expect(log.handle(event), event.kind).toEqual([]);
        expect(log.progress("q")).toEqual({ step: 0, count: 0, need: 1 });
      }

      expect(log.handle(right)).toEqual([
        { quest: "q", kind: "step_advanced", step: 1, count: 0, need: 1 },
      ]);
      expect(log.progress("q")).toEqual({ step: 1, count: 0, need: 1 });
    },
  );

  it.each([
    { name: "the right item to someone else", id: "plank", to: "owl" },
    { name: "another item to the right receiver", id: "acorn", to: "beaver" },
    { name: "the right item to nobody", id: "plank", to: "" },
  ])("does not count $name as a delivery", ({ id, to }) => {
    const deliver = { type: "deliver", item: "plank", npc: "beaver" };
    const log = startedLog([quest("q", [deliver, afterwards])], "q");

    expect(log.handle({ kind: "item_delivered", id, to })).toEqual([]);

    expect(log.progress("q")).toEqual({ step: 0, count: 0, need: 1 });
  });

  const fireflyAtNight = { companion: "firefly", time: "night" } as const;
  it.each<{
    name: string;
    step: object;
    talk: Partial<Extract<QuestEvent, { kind: "talked_to" }>>;
    moves: boolean;
  }>([
    {
      name: "firefly at night",
      step: fireflyAtNight,
      talk: { companion: "firefly", time: "night" },
      moves: true,
    },
    {
      name: "another companion at night",
      step: fireflyAtNight,
      talk: { companion: "frog", time: "night" },
      moves: false,
    },
    {
      name: "no companion at night",
      step: fireflyAtNight,
      talk: { time: "night" },
      moves: false,
    },
    {
      name: "firefly by day",
      step: fireflyAtNight,
      talk: { companion: "firefly", time: "day" },
      moves: false,
    },
    {
      name: "firefly at an unknown time",
      step: fireflyAtNight,
      talk: { companion: "firefly" },
      moves: false,
    },
    {
      name: "firefly at night to someone else",
      step: fireflyAtNight,
      talk: { id: "mayor_owl", companion: "firefly", time: "night" },
      moves: false,
    },
    {
      name: "plain talk with a companion by day",
      step: {},
      talk: { companion: "frog", time: "day" },
      moves: true,
    },
    {
      name: "plain talk alone at night",
      step: {},
      talk: { time: "night" },
      moves: true,
    },
    {
      name: "plain talk with nothing known",
      step: {},
      talk: {},
      moves: true,
    },
  ])(
    "counts a talk only with the companion and time the step asks for: $name",
    ({ step, talk, moves }) => {
      const steps = [{ type: "talk", npc: "pip_mouse", ...step }, afterwards];
      const log = startedLog([quest("q", steps)], "q");

      log.handle({ kind: "talked_to", id: "pip_mouse", ...talk });

      expect(log.progress("q")?.step).toBe(moves ? 1 : 0);
    },
  );

  it.each<{ step: Partial<Step>; event: CountedEvent }>([
    {
      step: { type: "collect", item: "berry" },
      event: { kind: "item_collected", id: "berry" },
    },
    {
      step: { type: "deliver", item: "plank", npc: "beaver" },
      event: { kind: "item_delivered", id: "plank", to: "beaver" },
    },
    {
      step: { type: "defeat", enemy: "sulky_slime" },
      event: { kind: "enemy_defeated", id: "sulky_slime" },
    },
  ])(
    "counts a $step.type step up to its need and starts the next one at zero",
    ({ step, event }) => {
      const steps = [
        { ...step, count: 5 },
        { ...step, count: 3 },
        { ...step, count: 2 },
        afterwards,
      ];
      const log = startedLog([quest("q", steps)], "q");
      const play = (n: number) => log.handle({ ...event, n });

      // An n of 0 counts as one.
      expect(play(0)).toEqual([
        { quest: "q", kind: "progressed", step: 0, count: 1, need: 5 },
      ]);
      expect(play(1)).toEqual([
        { quest: "q", kind: "progressed", step: 0, count: 2, need: 5 },
      ]);
      expect(log.progress("q")).toEqual({ step: 0, count: 2, need: 5 });
      expect(play(1)).toEqual([
        { quest: "q", kind: "progressed", step: 0, count: 3, need: 5 },
      ]);
      expect(play(1)).toEqual([
        { quest: "q", kind: "progressed", step: 0, count: 4, need: 5 },
      ]);
      expect(play(1)).toEqual([
        { quest: "q", kind: "step_advanced", step: 1, count: 0, need: 3 },
      ]);
      expect(play(2)).toEqual([
        { quest: "q", kind: "progressed", step: 1, count: 2, need: 3 },
      ]);
      // One left but five handed in: the extra four are not carried over.
      expect(play(5)).toEqual([
        { quest: "q", kind: "step_advanced", step: 2, count: 0, need: 2 },
      ]);
      expect(log.progress("q")).toEqual({ step: 2, count: 0, need: 2 });
    },
  );

  it("completes a counted last step only when its counter is full", () => {
    const steps = [{ type: "collect", item: "berry", count: 3 }];
    const log = startedLog([quest("berries", steps)], "berries");

    expect(log.handle({ kind: "item_collected", id: "berry", n: 2 })).toEqual([
      { quest: "berries", kind: "progressed", step: 0, count: 2, need: 3 },
    ]);
    expect(log.status("berries")).toBe("active");

    // One left but four picked: the full counter stops at its need.
    expect(log.handle({ kind: "item_collected", id: "berry", n: 4 })).toEqual([
      {
        quest: "berries",
        kind: "completed",
        step: 0,
        count: 3,
        need: 3,
        reward: { sticker: "", item: "" },
      },
    ]);
    expect(log.status("berries")).toBe("done");
  });

  it("reaches only the current step of an active quest", () => {
    const log = createQuestLog([missingHat]);
    expect(log.handle(toMeadow)).toEqual([]);
    expect(log.status("missing_hat")).toBe("not_started");

    log.start("missing_hat");
    expect(log.handle(hatFound)).toEqual([]);
    expect(log.handle(grandma)).toEqual([]);
    expect(log.progress("missing_hat")).toEqual({ step: 0, count: 0, need: 1 });

    log.handle(toMeadow);
    expect(log.handle(toMeadow)).toEqual([]);
    expect(log.handle(grandma)).toEqual([]);
    expect(log.progress("missing_hat")).toEqual({ step: 1, count: 0, need: 1 });
  });

  it("moves every matching quest by one step, in definition order", () => {
    const owl = { type: "talk", npc: "owl" };
    const log = startedLog(
      [
        quest("letters", [owl, owl, afterwards]),
        quest("not_yet", [owl, afterwards]),
        quest("stars", [owl, { type: "find", target: "star" }]),
      ],
      // Started out of definition order on purpose.
      "stars",
      "letters",
    );

    expect(log.handle({ kind: "talked_to", id: "owl" })).toEqual([
      { quest: "letters", kind: "step_advanced", step: 1, count: 0, need: 1 },
      { quest: "stars", kind: "step_advanced", step: 1, count: 0, need: 1 },
    ]);

    expect(log.progress("letters")).toEqual({ step: 1, count: 0, need: 1 });
    expect(log.active()).toEqual(["letters", "stars"]);
  });

  it("completes the missing hat on its last step, with its reward", () => {
    const log = startedLog([missingHat], "missing_hat");
    const moved = { quest: "missing_hat", need: 1 };

    expect(log.handle(toMeadow)).toEqual([
      { ...moved, kind: "step_advanced", step: 1, count: 0 },
    ]);
    expect(log.handle(hatFound)).toEqual([
      { ...moved, kind: "step_advanced", step: 2, count: 0 },
    ]);
    expect(log.handle(grandma)).toEqual([
      {
        ...moved,
        kind: "completed",
        step: 2,
        count: 1,
        reward: { sticker: "hat_hero", item: "cookie" },
      },
    ]);

    expect(log.status("missing_hat")).toBe("done");
    expect(log.progress("missing_hat")).toBeUndefined();
  });

  it("never grants a done quest's reward again", () => {
    const talk = { type: "talk", npc: "grandma_hedgehog" };
    const log = startedLog(
      [
        quest("hat", [talk], { reward: { sticker: "hat_hero" } }),
        quest("tea", [talk, talk, afterwards]),
      ],
      "hat",
    );
    log.handle(grandma);
    expect(log.status("hat")).toBe("done");
    log.start("tea");

    // The event still reaches the active quest, and only that one.
    expect(log.handle(grandma)).toEqual([
      { quest: "tea", kind: "step_advanced", step: 1, count: 0, need: 1 },
    ]);
    expect(() => log.start("hat")).toThrow('quest "hat": already done');
    expect(log.handle(grandma)).toEqual([
      { quest: "tea", kind: "step_advanced", step: 2, count: 0, need: 1 },
    ]);
    expect(log.handle(grandma)).toEqual([]);
    expect(log.status("hat")).toBe("done");
    expect(log.active()).toEqual(["tea"]);
  });
});

describe("start", () => {
  it("makes a new quest active on its first step at zero", () => {
    const log = createQuestLog([missingHat, berryPie]);
    expect(log.status("berry_pie")).toBe("not_started");
    expect(log.active()).toEqual([]);

    log.start("berry_pie");

    expect(log.status("berry_pie")).toBe("active");
    expect(log.progress("berry_pie")).toEqual({ step: 0, count: 0, need: 5 });
    expect(log.active()).toEqual(["berry_pie"]);
  });

  it("keeps the progress of an active quest it refuses to start again", () => {
    const log = startedLog([berryPie], "berry_pie");
    log.handle({ kind: "item_collected", id: "berry", n: 2 });

    expect(() => log.start("berry_pie")).toThrow();

    expect(log.progress("berry_pie")).toEqual({ step: 0, count: 2, need: 5 });
  });

  /** A main or side quest that one talk with "<id>_npc" finishes. */
  const short = (id: string, main: boolean) =>
    quest(id, [{ type: "talk", npc: `${id}_npc` }], { main });
  const quests = [
    short("tree", true),
    short("castle", true),
    short("hat", false),
    short("pie", false),
    short("kite", false),
  ];

  function logWith(active: string[], done: string[]) {
    const log = createQuestLog(quests);
    for (const id of done) {
      log.start(id);
      log.handle({ kind: "talked_to", id: `${id}_npc` });
    }
    for (const id of active) {
      log.start(id);
    }
    return log;
  }

  it.each<{ name: string; active?: string[]; done?: string[]; id: string }>([
    { name: "a first side quest", id: "hat" },
    { name: "a second side quest", active: ["hat"], id: "pie" },
    {
      name: "a main quest beside two side quests",
      active: ["hat", "pie"],
      id: "tree",
    },
    {
      name: "a side quest beside a main and a side quest",
      active: ["tree", "hat"],
      id: "pie",
    },
    {
      name: "a side quest once one of two is done",
      active: ["pie"],
      done: ["hat"],
      id: "kite",
    },
    {
      name: "a main quest once the other one is done",
      done: ["tree"],
      id: "castle",
    },
  ])("allows $name", ({ active = [], done = [], id }) => {
    const log = logWith(active, done);
    expect(log.canStart(id)).toBe(true);

    log.start(id);

    expect(log.status(id)).toBe("active");
  });

  it.each<{
    name: string;
    active?: string[];
    done?: string[];
    id: string;
    reason: string;
  }>([
    {
      name: "a third side quest",
      active: ["hat", "pie"],
      id: "kite",
      reason: 'quest "kite": too many active side quests',
    },
    {
      name: "a second main quest",
      active: ["tree"],
      id: "castle",
      reason: 'quest "castle": too many active main quests',
    },
    {
      name: "an unknown quest",
      id: "no_such_quest",
      reason: 'quest "no_such_quest": unknown quest',
    },
    {
      name: "an active quest",
      active: ["hat"],
      id: "hat",
      reason: 'quest "hat": already active',
    },
    {
      name: "a done quest",
      done: ["hat"],
      id: "hat",
      reason: 'quest "hat": already done',
    },
  ])(
    "refuses $name and changes nothing",
    ({ active = [], done = [], id, reason }) => {
      const log = logWith(active, done);
      const before = log.entries();
      expect(log.canStart(id)).toBe(false);

      expect(() => log.start(id)).toThrow(reason);

      expect(log.entries()).toEqual(before);
    },
  );
});

describe("startHolding", () => {
  it.each<{
    name: string;
    countHeld: boolean;
    held: number;
    progress: QuestProgress;
    changes: Change[];
    asked: string[];
  }>([
    {
      name: "nothing held starts at zero",
      countHeld: true,
      held: 0,
      progress: { step: 0, count: 0, need: 4 },
      changes: [],
      asked: ["seed"],
    },
    {
      name: "one seed held starts at one of four",
      countHeld: true,
      held: 1,
      progress: { step: 0, count: 1, need: 4 },
      changes: [
        { quest: "tree", kind: "progressed", step: 0, count: 1, need: 4 },
      ],
      asked: ["seed"],
    },
    {
      name: "more seeds held than needed finish the step",
      countHeld: true,
      held: 6,
      progress: { step: 1, count: 0, need: 1 },
      changes: [
        { quest: "tree", kind: "step_advanced", step: 1, count: 0, need: 1 },
      ],
      asked: ["seed"],
    },
    {
      name: "a step without count_held does not ask what is held",
      countHeld: false,
      held: 3,
      progress: { step: 0, count: 0, need: 4 },
      changes: [],
      asked: [],
    },
  ])(
    "counts the items already held on a first count_held step: $name",
    ({ countHeld, held, progress, changes, asked }) => {
      const seeds = { type: "collect", item: "seed", count: 4 };
      const steps = [{ ...seeds, count_held: countHeld }, afterwards];
      const log = createQuestLog([quest("tree", steps)]);
      const askedFor: string[] = [];

      const moved = log.startHolding("tree", (item) => {
        askedFor.push(item);
        return held;
      });

      expect(moved).toEqual(changes);
      expect(log.progress("tree")).toEqual(progress);
      expect(askedFor).toEqual(asked);
    },
  );
});

describe("entries", () => {
  it("lists every quest in definition order with where it stands", () => {
    const tea = quest("tea", [
      { type: "collect", item: "leaf", count: 3 },
      afterwards,
    ]);
    // Definition order differs from status order, so a listing sorted by
    // status would show.
    const log = startedLog(
      [missingHat, tea, berryPie],
      "missing_hat",
      "berry_pie",
    );
    const berry: QuestEvent = { kind: "item_collected", id: "berry" };
    for (const event of [toMeadow, hatFound, grandma, berry, berry]) {
      log.handle(event);
    }

    expect(log.entries()).toEqual([
      { quest: missingHat, status: "done", step: 2, count: 1, need: 1 },
      { quest: tea, status: "not_started", step: 0, count: 0, need: 3 },
      { quest: berryPie, status: "active", step: 0, count: 2, need: 5 },
    ]);
  });
});

describe("a quest id", () => {
  it.each<{
    id: string;
    definition: Quest | undefined;
    status: QuestStatus | undefined;
  }>([
    { id: "berry_pie", definition: berryPie, status: "not_started" },
    { id: "no_such_quest", definition: undefined, status: undefined },
  ])("$id gives its definition and status, if any", (want) => {
    const log = createQuestLog([berryPie]);

    expect(log.definition(want.id)).toEqual(want.definition);
    expect(log.status(want.id)).toBe(want.status);
  });
});
