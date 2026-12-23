import { describe, expect, it } from "vitest";
import type { TimeOfDay } from "../critter/species";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest } from "../quest/definition";
import type { Change } from "../quest/log";
import { createSession } from "./session";
import type { ItemKey } from "./session";
import type { InitialTalkState } from "./talkState";

const hats = ["glow_hat", "leaf_crown"];

const catalog = parseCatalog(
  ["berry", "cookie", "grandmas_hat", "glow_seed", "key", "plank", ...hats].map(
    (id) => ({
      id,
      name: { en: id, sv: id },
      icon: id,
      hat: hats.includes(id),
    }),
  ),
);

const berryPie = {
  id: "berry_pie",
  steps: [
    { type: "collect", item: "berry", count: 5 },
    { type: "talk", npc: "baker_badger" },
  ],
};

/** Ends with its one hat, so picking that up finishes it. */
const missingHat = {
  id: "missing_hat",
  steps: [{ type: "collect", item: "grandmas_hat", count: 1 }],
  reward: { sticker: "hat_hero", item: "cookie" },
};

const sleepyTree = {
  id: "sleepy_tree",
  main: true,
  steps: [
    { type: "collect", item: "glow_seed", count: 4, count_held: true },
    { type: "talk", npc: "mayor_owl" },
  ],
};

const fixBridge = {
  id: "fix_bridge",
  steps: [
    { type: "collect", item: "plank", count: 3 },
    { type: "deliver", item: "plank", count: 3, npc: "beaver_woodcutter" },
  ],
};

const fireflyLight = {
  id: "firefly_light",
  steps: [
    { type: "talk", npc: "pip_mouse", companion: "firefly", time: "night" },
  ],
};

const slimeHunt = {
  id: "slime_hunt",
  steps: [
    { type: "defeat", enemy: "sulky_slime", count: 3 },
    { type: "talk", npc: "baker_badger" },
  ],
};

const frogFriend = {
  id: "frog_friend",
  steps: [
    { type: "befriend", critter: "frog" },
    { type: "talk", npc: "grandma_hedgehog" },
  ],
};

/** The critter species of the shipped critters.json. */
const shippedSpecies = ["firefly", "frog", "snail", "bird", "squirrel"];

/** A session over the quests, and the changes its listener has heard. */
function play(
  quests: object | object[],
  initial?: InitialTalkState,
  timeOfDay?: () => TimeOfDay,
) {
  const session = createSession(
    [quests].flat().map(parseQuest),
    catalog,
    initial,
    timeOfDay,
  );
  const changes: Change[] = [];
  session.onChange((change) => changes.push(change));
  return { session, changes };
}

const inMeadow = (objectId: number): ItemKey => ({ map: "meadow", objectId });

describe("collect", () => {
  it("counts each map item once towards the active collect step", () => {
    const { session, changes } = play(berryPie);
    session.startQuest("berry_pie");

    // The same object id on another map is another item.
    for (const key of [
      inMeadow(12),
      inMeadow(3),
      { map: "forest", objectId: 3 },
      inMeadow(5),
      { map: "forest", objectId: 2 },
    ]) {
      session.collect(key, "berry");
    }

    const quest = "berry_pie";
    expect(changes).toEqual([
      { quest, kind: "progressed", step: 0, count: 1, need: 5 },
      { quest, kind: "progressed", step: 0, count: 2, need: 5 },
      { quest, kind: "progressed", step: 0, count: 3, need: 5 },
      { quest, kind: "progressed", step: 0, count: 4, need: 5 },
      { quest, kind: "step_advanced", step: 1, count: 0, need: 1 },
    ]);
    expect(session.itemCount("berry")).toBe(5);
  });

  it.each([
    {
      name: "a map item picked before",
      key: inMeadow(3),
      item: "berry",
      reason: 'item "berry" from map "meadow" object 3: already picked up',
      shown: false,
    },
    {
      name: "an item the catalog does not know",
      key: inMeadow(4),
      item: "acorn",
      reason: 'item "acorn" from map "meadow" object 4: unknown item',
      shown: true,
    },
  ])("refuses $name and changes nothing", ({ key, item, reason, shown }) => {
    const { session, changes } = play(berryPie);
    session.startQuest("berry_pie");
    session.collect(inMeadow(3), "berry");
    changes.length = 0;

    expect(() => session.collect(key, item)).toThrow(reason);

    expect(changes).toEqual([]);
    expect(session.itemCount("berry")).toBe(1);
    expect(session.itemCount("acorn")).toBe(0);
    expect(session.itemShown(key, "")).toBe(shown);
  });
});

describe("itemShown", () => {
  it("shows a quest's item only while the quest is active and until it is picked", () => {
    const { session } = play(missingHat);
    const hat = inMeadow(9);
    // Never picked, so only the quest can hide the spare; free has no quest.
    const spare = inMeadow(10);
    const free = inMeadow(11);
    const shown = () => ({
      hat: session.itemShown(hat, "missing_hat"),
      spare: session.itemShown(spare, "missing_hat"),
      free: session.itemShown(free, ""),
    });
    expect(shown()).toEqual({ hat: false, spare: false, free: true });

    session.startQuest("missing_hat");
    expect(shown()).toEqual({ hat: true, spare: true, free: true });

    session.collect(hat, "grandmas_hat");
    expect(session.questStatus("missing_hat")).toBe("done");
    expect(shown()).toEqual({ hat: false, spare: false, free: true });
  });
});

describe("a finished quest", () => {
  it("gives its item and sticker once, before the listeners hear of it", () => {
    const { session } = play(missingHat);
    const seen: unknown[] = [];
    session.onChange(({ kind }) =>
      seen.push({
        kind,
        cookies: session.itemCount("cookie"),
        stickers: session.stickers(),
      }),
    );
    session.startQuest("missing_hat");

    session.collect(inMeadow(9), "grandmas_hat");
    session.collect(inMeadow(10), "grandmas_hat");

    expect(seen).toEqual([
      { kind: "completed", cookies: 1, stickers: ["hat_hero"] },
    ]);
    expect(session.itemCount("cookie")).toBe(1);
    expect(session.stickers()).toEqual(["hat_hero"]);
  });

  it("still gives its sticker when the catalog does not know its item", () => {
    const reward = { sticker: "hat_hero", item: "acorn" };
    const { session, changes } = play({ ...missingHat, reward });
    session.startQuest("missing_hat");

    session.collect(inMeadow(9), "grandmas_hat");

    expect(changes.map(({ kind }) => kind)).toEqual(["completed"]);
    expect(session.stickers()).toEqual(["hat_hero"]);
    expect(session.itemCount("acorn")).toBe(0);
  });
});

describe("startQuest", () => {
  it("starts a quest that counts held items with those counted", () => {
    const { session, changes } = play(sleepyTree, { items: { glow_seed: 3 } });

    session.startQuest("sleepy_tree");

    const quest = "sleepy_tree";
    expect(changes).toEqual([
      { quest, kind: "progressed", step: 0, count: 3, need: 4 },
    ]);

    session.collect(inMeadow(1), "glow_seed");

    expect(session.questStep("sleepy_tree")).toBe(1);
    expect(session.itemCount("glow_seed")).toBe(4);
  });
});

describe("talkTo", () => {
  it("hands over what the villager waits for and finishes the step", () => {
    const { session } = play(fixBridge);
    session.startQuest("fix_bridge");
    // The first three finish the collect step; the fourth is a spare.
    for (const objectId of [1, 2, 3, 4]) {
      session.collect(inMeadow(objectId), "plank");
    }

    session.talkTo("beaver_woodcutter");

    expect(session.questStatus("fix_bridge")).toBe("done");
    expect(session.itemCount("plank")).toBe(1);
  });

  it.each([
    {
      name: "the player holds too few",
      step: 1,
      planks: 2,
      npc: "beaver_woodcutter",
    },
    {
      name: "another villager is waiting for it",
      step: 1,
      planks: 3,
      npc: "grandma_hedgehog",
    },
    {
      name: "the quest is not on its deliver step yet",
      step: 0,
      planks: 3,
      npc: "beaver_woodcutter",
    },
  ])("hands over nothing when $name", ({ step, planks, npc }) => {
    const { session, changes } = play(fixBridge, {
      quests: { fix_bridge: { status: "active", step } },
      items: { plank: planks },
    });

    session.talkTo(npc);

    expect(changes).toEqual([]);
    expect(session.itemCount("plank")).toBe(planks);
    expect(session.questStep("fix_bridge")).toBe(step);
  });

  it("makes every delivery it can, quest by quest, before the talk counts", () => {
    const npc = "beaver_woodcutter";
    const deliver = (item: string, count: number) => ({
      type: "deliver",
      item,
      count,
      npc,
    });
    const active = { status: "active" } as const;
    const { session, changes } = play(
      [
        { id: "snack", steps: [deliver("berry", 5)] },
        { id: "roof", steps: [deliver("plank", 3), { type: "talk", npc }] },
        { id: "lamp", main: true, steps: [deliver("glow_seed", 1)] },
      ],
      {
        quests: { snack: active, roof: active, lamp: active },
        items: { berry: 4, plank: 3, glow_seed: 1 },
      },
    );

    session.talkTo(npc);

    expect(
      changes.map(({ quest, kind, step }) => ({ quest, kind, step })),
    ).toEqual([
      { quest: "roof", kind: "step_advanced", step: 1 },
      { quest: "lamp", kind: "completed", step: 0 },
      { quest: "roof", kind: "completed", step: 1 },
    ]);
    expect(session.itemCount("berry")).toBe(4);
  });

  it.each([
    {
      name: "counts at night",
      timeOfDay: () => "night" as const,
      status: "done",
    },
    {
      name: "does not count when the time of day is not known",
      timeOfDay: undefined,
      status: "active",
    },
  ])(
    "a talk with the firefly along, for a step that needs it at night, $name",
    ({ timeOfDay, status }) => {
      const { session } = play(
        fireflyLight,
        { companion: "firefly" },
        timeOfDay,
      );
      session.startQuest("firefly_light");

      session.talkTo("pip_mouse");

      expect(session.questStatus("firefly_light")).toBe(status);
    },
  );
});

describe("enterArea", () => {
  it("moves a quest on when the player enters the area it leads to", () => {
    const { session, changes } = play({
      id: "missing_hat",
      steps: [
        { type: "goto", target: "meadow" },
        { type: "talk", npc: "grandma_hedgehog" },
      ],
    });
    session.startQuest("missing_hat");

    session.enterArea("village");
    expect(changes).toEqual([]);

    session.enterArea("meadow");
    expect(session.questStep("missing_hat")).toBe(1);
  });
});

describe("save points", () => {
  it("come after every quest start, quest change, given item and new sticker", () => {
    const hatHunt = {
      ...missingHat,
      steps: [{ type: "goto", target: "meadow" }, ...missingHat.steps],
    };
    const meadowWalk = {
      id: "meadow_walk",
      steps: [{ type: "goto", target: "meadow" }],
    };
    const { session, changes } = play([hatHunt, meadowWalk, sleepyTree]);
    // What a save taken at each save point would hold, and how many changes
    // the onChange listeners had heard by then.
    const saves: object[] = [];
    session.onSavePoint(() =>
      saves.push({
        heard: changes.length,
        quests: session
          .questEntries()
          .map(({ status, step, count }) => `${status} ${step}:${count}`),
        seeds: session.itemCount("glow_seed"),
        stickers: session.stickers(),
      }),
    );
    const savesOf = (action: () => void) => {
      saves.length = 0;
      changes.length = 0;
      action();
      return [...saves];
    };

    const idle = "not_started 0:0";
    let now = { seeds: 0, stickers: [] as string[] };
    expect(savesOf(() => session.startQuest("missing_hat"))).toEqual([
      { ...now, heard: 0, quests: ["active 0:0", idle, idle] },
    ]);
    expect(savesOf(() => session.startQuest("meadow_walk"))).toEqual([
      { ...now, heard: 0, quests: ["active 0:0", "active 0:0", idle] },
    ]);

    // One arrival moves two quests.
    let quests = ["active 1:0", "done 0:1", idle];
    expect(savesOf(() => session.enterArea("meadow"))).toEqual([
      { ...now, heard: 1, quests },
      { ...now, heard: 2, quests },
    ]);

    // No quest is waiting for the seed.
    now = { ...now, seeds: 1 };
    expect(savesOf(() => session.give("glow_seed"))).toEqual([
      { ...now, heard: 0, quests },
    ]);

    // The start is one save point, and counting the held seed another.
    quests = ["active 1:0", "done 0:1", "active 0:1"];
    expect(savesOf(() => session.startQuest("sleepy_tree"))).toEqual([
      { ...now, heard: 0, quests },
      { ...now, heard: 1, quests },
    ]);

    // The reward's sticker is in place, and is no save point of its own.
    quests = ["done 1:1", "done 0:1", "active 0:1"];
    now = { ...now, stickers: ["hat_hero"] };
    expect(savesOf(() => session.collect(inMeadow(9), "grandmas_hat"))).toEqual(
      [{ ...now, heard: 1, quests }],
    );

    now = { ...now, stickers: ["hat_hero", "frog"] };
    expect(
      savesOf(() => expect(session.unlockSticker("frog")).toBe(true)),
    ).toEqual([{ ...now, heard: 0, quests }]);
  });

  it("do not come when nothing worth saving happened", () => {
    const { session } = play(missingHat);
    session.startQuest("missing_hat");
    session.unlockSticker("frog");
    let saves = 0;
    session.onSavePoint(() => saves++);

    expect(session.unlockSticker("frog")).toBe(false);
    expect(() => session.startQuest("missing_hat")).toThrow("already active");
    session.collect(inMeadow(4), "berry");
    session.talkTo("baker_badger");

    expect(saves).toBe(0);
    expect(session.stickers()).toEqual(["frog"]);
  });
});

describe("collectDrop and give", () => {
  it.each(["collectDrop", "give"] as const)(
    "%s counts towards the active collect step, and the player holds the item",
    (method) => {
      const { session, changes } = play(berryPie);
      session.startQuest("berry_pie");

      session[method]("berry");

      expect(changes).toEqual([
        { quest: "berry_pie", kind: "progressed", step: 0, count: 1, need: 5 },
      ]);
      expect(session.itemCount("berry")).toBe(1);
    },
  );

  it.each(["collectDrop", "give"] as const)(
    "%s refuses an item the catalog does not know and changes nothing",
    (method) => {
      // Waits for the unknown item, so counting it would show.
      const { session, changes } = play({
        id: "acorn_pie",
        steps: [{ type: "collect", item: "acorn", count: 5 }],
      });
      session.startQuest("acorn_pie");
      let saves = 0;
      session.onSavePoint(() => saves++);

      expect(() => session[method]("acorn")).toThrow('"acorn": unknown item');

      expect(changes).toEqual([]);
      expect(saves).toBe(0);
      expect(session.itemCount("acorn")).toBe(0);
    },
  );
});

describe("spend", () => {
  it("takes one held item, and nothing when the player holds none", () => {
    const { session } = play([], { items: { cookie: 2 } });
    let saves = 0;
    session.onSavePoint(() => saves++);

    expect(session.spend("cookie")).toBe(true);
    expect(session.itemCount("cookie")).toBe(1);

    expect(session.spend("berry")).toBe(false);
    expect(session.spend("pinecone")).toBe(false);
    expect(session.itemCount("berry")).toBe(0);
    expect(session.itemCount("pinecone")).toBe(0);
    expect(session.itemCount("cookie")).toBe(1);
    expect(saves).toBe(0);
  });
});

describe("defeatEnemy", () => {
  it("counts only the named enemy, and only while the quest is active", () => {
    const { session, changes } = play(slimeHunt);

    session.defeatEnemy("sulky_slime");
    session.startQuest("slime_hunt");
    session.defeatEnemy("grumpy_mushroom");
    expect(changes).toEqual([]);

    session.defeatEnemy("sulky_slime");
    session.defeatEnemy("sulky_slime");
    session.defeatEnemy("sulky_slime");
    const quest = "slime_hunt";
    expect(changes).toEqual([
      { quest, kind: "progressed", step: 0, count: 1, need: 3 },
      { quest, kind: "progressed", step: 0, count: 2, need: 3 },
      { quest, kind: "step_advanced", step: 1, count: 0, need: 1 },
    ]);

    session.talkTo("baker_badger");
    expect(session.questStatus("slime_hunt")).toBe("done");
    changes.length = 0;
    session.defeatEnemy("sulky_slime");
    expect(changes).toEqual([]);
  });
});

describe("clearRoom", () => {
  it("moves a quest on when the room it names is cleared, not another", () => {
    const { session, changes } = play({
      id: "cellar_sweep",
      steps: [
        { type: "clear", room: "cellar" },
        { type: "talk", npc: "baker_badger" },
      ],
    });
    session.startQuest("cellar_sweep");

    session.clearRoom("attic");
    expect(changes).toEqual([]);

    session.clearRoom("cellar");
    expect(session.questStep("cellar_sweep")).toBe(1);
  });
});

describe("unlockDoor", () => {
  it("opens a key door only by spending one key, and the door stays open", () => {
    const { session } = play([]);
    const gate = { map: "puzzle_test", objectId: 40 };
    const shed = { map: "puzzle_test", objectId: 41 };
    let saves = 0;

    expect(session.unlockDoor(gate)).toBe(false);
    expect(session.doorOpened(gate)).toBe(false);

    session.give("key");
    session.onSavePoint(() => saves++);
    expect(session.unlockDoor(gate)).toBe(true);
    expect(session.doorOpened(gate)).toBe(true);
    expect(session.itemCount("key")).toBe(0);

    // The one key is spent, so another door stays locked.
    expect(session.unlockDoor(shed)).toBe(false);
    expect(session.doorOpened(shed)).toBe(false);
    expect(saves).toBe(0);

    session.give("key");
    expect(session.unlockDoor(gate)).toBe(true);
    expect(session.itemCount("key")).toBe(1);
  });
});

describe("solvePuzzle", () => {
  it("moves the quest step on once, and only that map's puzzle stays solved", () => {
    // Two steps for the same puzzle, so counting it twice would show.
    const { session, changes } = play({
      id: "garden_gate",
      steps: [
        { type: "puzzle", room: "flower_room" },
        { type: "puzzle", room: "flower_room" },
      ],
    });
    session.startQuest("garden_gate");
    const puzzle = { map: "puzzle_test", id: "flower_room" };
    expect(session.puzzleSolved(puzzle)).toBe(false);

    session.solvePuzzle(puzzle);
    session.solvePuzzle(puzzle);

    expect(changes).toEqual([
      {
        quest: "garden_gate",
        kind: "step_advanced",
        step: 1,
        count: 0,
        need: 1,
      },
    ]);
    expect(session.puzzleSolved(puzzle)).toBe(true);
    expect(session.puzzleSolved({ ...puzzle, map: "meadow" })).toBe(false);
  });

  it("is no save point when no quest waits for the puzzle", () => {
    const { session } = play([]);
    let saves = 0;
    session.onSavePoint(() => saves++);

    session.solvePuzzle({ map: "puzzle_test", id: "flower_room" });

    expect(saves).toBe(0);
  });
});

describe("cutBramble", () => {
  it("keeps the bramble cut, and is a save point the first time only", () => {
    const { session } = play([]);
    const saves: boolean[] = [];
    session.onSavePoint(() => saves.push(session.brambleCut(inMeadow(5))));
    expect(session.brambleCut(inMeadow(5))).toBe(false);

    session.cutBramble(inMeadow(5));
    session.cutBramble(inMeadow(5));

    expect(saves).toEqual([true]);
    expect(session.brambleCut(inMeadow(5))).toBe(true);
    expect(session.brambleCut(inMeadow(6))).toBe(false);
  });
});

describe("decorate", () => {
  it("puts only unlocked stickers on a wall slot, and only a change is a save point", () => {
    const { session } = play([]);
    session.unlockSticker("frog");
    session.unlockSticker("bird");
    const slot = { map: "house", objectId: 7 };
    // What the slot held at each save point.
    const saves: (string | undefined)[] = [];
    session.onSavePoint(() => saves.push(session.decoration(slot)));
    const locked = 'sticker "snail" on map "house" object 7: not unlocked';

    expect(() => session.decorate(slot, "snail")).toThrow(locked);
    expect(session.decoration(slot)).toBeUndefined();
    session.decorate(slot, "");
    expect(saves).toEqual([]);

    session.decorate(slot, "frog");
    session.decorate(slot, "frog");
    expect(saves).toEqual(["frog"]);

    session.decorate(slot, "bird");
    expect(() => session.decorate(slot, "snail")).toThrow(locked);
    expect(session.decoration(slot)).toBe("bird");
    expect(saves).toEqual(["frog", "bird"]);

    session.decorate(slot, "");
    session.decorate(slot, "");
    expect(saves).toEqual(["frog", "bird", undefined]);
    expect(session.decoration(slot)).toBeUndefined();
  });

  it("lets the same sticker hang on several slots", () => {
    const { session } = play([]);
    session.unlockSticker("frog");
    const left = { map: "house", objectId: 7 };
    const right = { map: "house", objectId: 8 };

    session.decorate(left, "frog");
    session.decorate(right, "frog");
    expect(session.decoration(left)).toBe("frog");
    expect(session.decoration(right)).toBe("frog");

    session.decorate(left, "");

    expect(session.decoration(left)).toBeUndefined();
    expect(session.decoration(right)).toBe("frog");
  });
});

describe("befriend", () => {
  it("unlocks the sticker and gives its rewards the first time only", () => {
    const { session } = play([]);
    const saves: object[] = [];
    session.onSavePoint(() =>
      saves.push({
        stickers: session.stickers(),
        cookies: session.itemCount("cookie"),
        weapons: session.weapons(),
      }),
    );
    const befriend = () =>
      session.befriend("grumbling_grub", ["cookie"], "sturdy_stick");

    expect(befriend()).toBe(true);
    expect(befriend()).toBe(false);

    expect(saves).toEqual([
      {
        stickers: ["grumbling_grub"],
        cookies: 1,
        weapons: ["sturdy_stick"],
      },
    ]);
    expect(session.stickers()).toEqual(["grumbling_grub"]);
    expect(session.itemCount("cookie")).toBe(1);

    // A critter without rewards gives its sticker alone.
    expect(session.befriend("frog", [], "")).toBe(true);
    expect(session.stickers()).toEqual(["grumbling_grub", "frog"]);
    expect(session.weapons()).toEqual(["sturdy_stick"]);
  });

  it("moves a befriend step on, also for a species befriended before", () => {
    const { session, changes } = play(frogFriend);
    session.befriend("frog", [], "");
    session.startQuest("frog_friend");
    expect(changes).toEqual([]);

    session.befriend("snail", [], "");
    expect(changes).toEqual([]);

    session.befriend("frog", [], "");

    expect(changes).toEqual([
      {
        quest: "frog_friend",
        kind: "step_advanced",
        step: 1,
        count: 0,
        need: 1,
      },
    ]);
  });

  it("has every reward in place at each save point, and a collect step counts them", () => {
    const { session } = play(sleepyTree);
    session.startQuest("sleepy_tree");
    const saves: object[] = [];
    session.onSavePoint(() =>
      saves.push({
        counted: session.questEntries()[0].count,
        stickers: session.stickers(),
        seeds: session.itemCount("glow_seed"),
        cookies: session.itemCount("cookie"),
        weapons: session.weapons(),
      }),
    );

    // The unknown acorn is skipped, and costs the player nothing else.
    session.befriend(
      "grumbling_grub",
      ["acorn", "glow_seed", "cookie"],
      "sturdy_stick",
    );

    const rewarded = {
      counted: 1,
      stickers: ["grumbling_grub"],
      seeds: 1,
      cookies: 1,
      weapons: ["sturdy_stick"],
    };
    // One for the collect step's progress, one for the befriending.
    expect(saves).toEqual([rewarded, rewarded]);
    expect(session.itemCount("acorn")).toBe(0);
  });
});

describe("the companion", () => {
  it.each([
    {
      name: "a species not befriended yet",
      species: shippedSpecies,
      choose: "snail",
      reason: 'companion "snail": not befriended',
    },
    {
      name: "a befriended boss, which is no species",
      species: shippedSpecies,
      choose: "grumbling_grub",
      reason: 'companion "grumbling_grub": not a critter species',
    },
    {
      name: "a befriended critter while no species are set",
      species: [],
      choose: "bird",
      reason: 'companion "bird": not a critter species',
    },
  ])("cannot be $name", ({ species, choose, reason }) => {
    const { session } = play([], { companion: "frog" });
    session.setSpecies(species);
    session.unlockSticker("bird");
    session.unlockSticker("grumbling_grub");

    expect(() => session.setCompanion(choose)).toThrow(reason);

    expect(session.companion()).toBe("frog");
  });

  it("is saved when it changes, not when the same one is chosen again", () => {
    const { session } = play([]);
    session.setSpecies(shippedSpecies);
    session.befriend("frog", [], "");
    session.befriend("snail", [], "");
    // Who followed the player at each save point.
    const saves: (string | undefined)[] = [];
    session.onSavePoint(() => saves.push(session.companion()));

    session.clearCompanion();
    expect(saves).toEqual([]);

    session.setCompanion("frog");
    session.setCompanion("frog");
    expect(saves).toEqual(["frog"]);

    session.setCompanion("snail");
    expect(() => session.setCompanion("squirrel")).toThrow("not befriended");
    expect(saves).toEqual(["frog", "snail"]);

    session.clearCompanion();
    session.clearCompanion();
    expect(saves).toEqual(["frog", "snail", undefined]);
    expect(session.companion()).toBeUndefined();
  });

  it.each<{
    name: string;
    time: TimeOfDay;
    sentHome: boolean;
    status: string;
  }>([
    { name: "along at night", time: "night", sentHome: false, status: "done" },
    { name: "along by day", time: "day", sentHome: false, status: "active" },
    {
      name: "sent home at night",
      time: "night",
      sentHome: true,
      status: "active",
    },
  ])(
    "decides a talk that needs the firefly at night: $name, the quest is $status",
    ({ time, sentHome, status }) => {
      const { session } = play(fireflyLight, {}, () => time);
      session.setSpecies(shippedSpecies);
      session.befriend("firefly", [], "");
      session.setCompanion("firefly");
      if (sentHome) {
        session.clearCompanion();
      }
      session.startQuest("firefly_light");

      session.talkTo("pip_mouse");

      expect(session.questStatus("firefly_light")).toBe(status);
    },
  );
});

describe("grantWeapon", () => {
  it("is one save point for a new weapon and none for an owned one", () => {
    const { session } = play([]);
    const saves: string[][] = [];
    session.onSavePoint(() => saves.push(session.weapons()));

    session.grantWeapon("sturdy_stick");
    session.grantWeapon("sturdy_stick");

    expect(saves).toEqual([["sturdy_stick"]]);
    expect(session.weapons()).toEqual(["sturdy_stick"]);
  });
});

describe("the worn hat", () => {
  it("is saved only when it changes, and must be a hat the player holds", () => {
    const { session } = play([], { items: { berry: 1, glow_hat: 1 } });
    // What the critter wore at each save point.
    const saves: (string | undefined)[] = [];
    session.onSavePoint(() => saves.push(session.hat()));

    session.takeOffHat();
    expect(saves).toEqual([]);

    session.wearHat("glow_hat");
    session.wearHat("glow_hat");
    expect(saves).toEqual(["glow_hat"]);

    expect(() => session.wearHat("berry")).toThrow('hat "berry": not a hat');
    expect(() => session.wearHat("leaf_crown")).toThrow(
      'hat "leaf_crown": not held',
    );
    expect(session.hat()).toBe("glow_hat");
    expect(saves).toEqual(["glow_hat"]);

    session.collectDrop("leaf_crown");
    session.wearHat("leaf_crown");
    expect(saves).toEqual(["glow_hat", "leaf_crown"]);

    session.takeOffHat();
    session.takeOffHat();
    expect(saves).toEqual(["glow_hat", "leaf_crown", undefined]);
    expect(session.hat()).toBeUndefined();
    expect(session.itemCount("leaf_crown")).toBe(1);
  });

  it("comes off when the last one of it is spent or handed over", () => {
    const npc = "grandma_hedgehog";
    const { session } = play(
      {
        id: "crown_gift",
        steps: [{ type: "deliver", item: "leaf_crown", count: 1, npc }],
      },
      { items: { berry: 1, leaf_crown: 2, glow_hat: 1 } },
    );
    session.startQuest("crown_gift");
    session.wearHat("leaf_crown");

    // The last berry is not the hat, and one crown is left.
    session.spend("berry");
    session.spend("leaf_crown");
    expect(session.hat()).toBe("leaf_crown");

    session.talkTo(npc);
    expect(session.hat()).toBeUndefined();

    session.wearHat("glow_hat");
    session.spend("glow_hat");
    expect(session.hat()).toBeUndefined();
  });
});

describe("equip", () => {
  it("is saved only when the choice changes, and must be an owned weapon", () => {
    const { session } = play([]);
    const saves: (string | undefined)[] = [];
    session.onSavePoint(() => saves.push(session.inventory().chosenWeapon()));

    session.equip("stick");
    session.equip("stick");
    expect(() => session.equip("sparkle_wand")).toThrow(
      expect.objectContaining({ code: "not-owned" }),
    );

    expect(saves).toEqual(["stick"]);
    expect(session.inventory().chosenWeapon()).toBe("stick");
  });
});
