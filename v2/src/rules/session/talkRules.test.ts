import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TimeOfDay } from "../critter/species";
import { parseDialogue } from "../dialogue/dialogue";
import type { Runner } from "../dialogue/runner";
import { startDialogue } from "../dialogue/runner";
import { parseQuest } from "../quest/definition";
import { talkRules } from "./talkRules";
import type { InitialTalkState } from "./talkState";
import { createTalkState } from "./talkState";

/** Reads one of the game's own data files, such as "quests/berry_pie". */
function shipped(name: string): unknown {
  const file = new URL(`../../../../assets/data/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Three side quests: two others can take both places for side quests. */
const sideQuests = ["missing_hat", "berry_pie", "fix_bridge"];

function setUp({
  quests = sideQuests,
  initial,
  time = "day",
}: {
  quests?: string[];
  initial?: InitialTalkState;
  time?: TimeOfDay;
} = {}) {
  const state = createTalkState(
    quests.map((id) => parseQuest(shipped(`quests/${id}`))),
    initial,
  );
  return { state, rules: talkRules(state, () => time) };
}

describe("a conversation over the talk state", () => {
  /** A game with one quest, and a villager to talk to again and again. */
  function village(npc: string, quest: string) {
    const { state, rules } = setUp({ quests: [quest] });
    const dialogue = parseDialogue(shipped(`dialogue/${npc}`));
    return { state, talk: () => startDialogue(dialogue, rules, rules) };
  }

  const choiceTexts = (runner: Runner) =>
    runner.choices().map(({ text }) => text);

  it("has Grandma offer the hat quest, and yes starts it", () => {
    const { state, talk } = village("grandma_hedgehog", "missing_hat");
    const runner = talk();
    expect(runner.line()?.text).toBe("grandma.hat.offer.1");

    runner.advance();
    runner.choose(0);

    expect(state.questStatus("missing_hat")).toBe("active");
    expect(runner.line()?.text).toBe("grandma.hat.accepted");
    expect(talk().line()?.text).toBe("grandma.hat.looking");
  });

  it("has Mayor Owl ask to wake the tree, and cheer on a player who said yes", () => {
    const { talk } = village("mayor_owl", "sleepy_tree");
    const runner = talk();
    expect(runner.line()?.text).toBe("mayor.tree.offer.1");
    expect(choiceTexts(runner)).toEqual([]);

    runner.advance();
    expect(runner.line()?.text).toBe("mayor.tree.offer.2");
    expect(choiceTexts(runner)).toEqual(["ui.yes", "ui.later"]);

    runner.choose(0);
    expect(runner.line()?.text).toBe("mayor.tree.accepted");

    runner.advance();
    expect(runner.done()).toBe(true);
    expect(talk().line()?.text).toBe("mayor.tree.looking");
  });

  it("has Mayor Owl ask again after the player said later", () => {
    const { state, talk } = village("mayor_owl", "sleepy_tree");
    const runner = talk();
    runner.advance();

    runner.choose(1);

    expect(runner.done()).toBe(true);
    expect(state.questStatus("sleepy_tree")).toBe("not_started");
    expect(talk().line()?.text).toBe("mayor.tree.offer.1");
  });
});

describe("holds", () => {
  const games = {
    "a new game": {},
    "a game with two other side quests active": {
      quests: {
        berry_pie: { status: "active" },
        fix_bridge: { status: "active" },
      },
    },
    "a game on step 1 of the quest": {
      quests: { missing_hat: { status: "active", step: 1 } },
    },
    "a game with the quest done": {
      quests: { missing_hat: { status: "done" } },
    },
  } satisfies Record<string, InitialTalkState>;

  it.each<{
    game: keyof typeof games;
    is: string;
    step?: number;
    want: boolean;
  }>([
    { game: "a new game", is: "not_started", want: true },
    { game: "a new game", is: "available", want: true },
    { game: "a new game", is: "active", want: false },
    { game: "a new game", is: "active", step: 0, want: false },
    { game: "a new game", is: "done", want: false },

    {
      game: "a game with two other side quests active",
      is: "not_started",
      want: true,
    },
    {
      game: "a game with two other side quests active",
      is: "available",
      want: false,
    },

    { game: "a game on step 1 of the quest", is: "not_started", want: false },
    { game: "a game on step 1 of the quest", is: "available", want: false },
    { game: "a game on step 1 of the quest", is: "active", want: true },
    {
      game: "a game on step 1 of the quest",
      is: "active",
      step: 1,
      want: true,
    },
    {
      game: "a game on step 1 of the quest",
      is: "active",
      step: 0,
      want: false,
    },
    {
      game: "a game on step 1 of the quest",
      is: "active",
      step: 2,
      want: false,
    },
    { game: "a game on step 1 of the quest", is: "done", want: false },

    { game: "a game with the quest done", is: "not_started", want: false },
    { game: "a game with the quest done", is: "available", want: false },
    { game: "a game with the quest done", is: "active", want: false },
    { game: "a game with the quest done", is: "active", step: 2, want: false },
    { game: "a game with the quest done", is: "done", want: true },
  ])("in $game, is $is with step $step: $want", ({ game, is, step, want }) => {
    const { rules } = setUp({ initial: games[game] });
    const condition = {
      quest: "missing_hat",
      is,
      ...(step === undefined ? {} : { step }),
    };

    expect(rules.holds(condition)).toBe(want);
  });

  it.each<{ along: string | undefined; asked: string; want: boolean }>([
    { along: "firefly", asked: "firefly", want: true },
    { along: "frog", asked: "firefly", want: false },
    { along: "frog", asked: "frog", want: true },
    { along: undefined, asked: "firefly", want: false },
  ])(
    "with companion $along, asked for $asked: $want",
    ({ along, asked, want }) => {
      const { rules } = setUp({ initial: { companion: along } });

      expect(rules.holds({ companion: asked })).toBe(want);
    },
  );

  it.each<{ held: number; count: number; want: boolean }>([
    { held: 0, count: 4, want: false },
    { held: 3, count: 4, want: false },
    { held: 4, count: 4, want: true },
    { held: 5, count: 4, want: true },
    { held: 1, count: 1, want: true },
  ])(
    "with $held glow seeds held, $count needed: $want",
    ({ held, count, want }) => {
      const { rules } = setUp({ initial: { items: { glow_seed: held } } });

      expect(rules.holds({ holds: "glow_seed", count })).toBe(want);
    },
  );

  it("counts an item the player never picked up as none", () => {
    expect(setUp().rules.holds({ holds: "glow_seed", count: 1 })).toBe(false);
  });

  it.each<{ time: TimeOfDay; asked: TimeOfDay; want: boolean }>([
    { time: "day", asked: "day", want: true },
    { time: "day", asked: "night", want: false },
    { time: "night", asked: "night", want: true },
    { time: "night", asked: "day", want: false },
  ])("by $time, asked for $asked: $want", ({ time, asked, want }) => {
    expect(setUp({ time }).rules.holds({ time: asked })).toBe(want);
  });

  it.each<{ name: string; condition: unknown }>([
    {
      name: "an unknown key",
      condition: { quest: "missing_hat", is: "active", when: "now" },
    },
    { name: "no known key", condition: { weather: "rain" } },
    {
      name: "an unknown is",
      condition: { quest: "missing_hat", is: "finished" },
    },
    { name: "no is", condition: { quest: "missing_hat" } },
    { name: "no quest", condition: { is: "done" } },
    {
      name: "step with not_started",
      condition: { quest: "missing_hat", is: "not_started", step: 0 },
    },
    {
      name: "step with done",
      condition: { quest: "missing_hat", is: "done", step: 2 },
    },
    {
      name: "a negative step",
      condition: { quest: "missing_hat", is: "active", step: -1 },
    },
    {
      name: "an unknown quest",
      condition: { quest: "sleepy_tree", is: "not_started" },
    },
    { name: "a text instead of an object", condition: "missing_hat" },
    { name: "an empty companion", condition: { companion: "" } },
    {
      name: "companion with quest",
      condition: { companion: "firefly", quest: "missing_hat" },
    },
    {
      name: "companion with is",
      condition: { companion: "firefly", is: "active" },
    },
    {
      name: "companion with step",
      condition: { companion: "firefly", step: 0 },
    },
    { name: "an empty holds", condition: { holds: "", count: 4 } },
    { name: "holds without count", condition: { holds: "glow_seed" } },
    {
      name: "holds with a count below 1",
      condition: { holds: "glow_seed", count: 0 },
    },
    {
      name: "holds with quest",
      condition: { holds: "glow_seed", count: 4, quest: "missing_hat" },
    },
    {
      name: "holds with companion",
      condition: { holds: "glow_seed", count: 4, companion: "firefly" },
    },
    {
      name: "holds with time",
      condition: { holds: "glow_seed", count: 4, time: "day" },
    },
    { name: "an unknown time", condition: { time: "noon" } },
    {
      name: "time with an unknown key",
      condition: { time: "day", when: "now" },
    },
  ])("throws an error naming a condition with $name", ({ condition }) => {
    const { rules } = setUp();

    expect(() => rules.holds(condition)).toThrow(JSON.stringify(condition));
  });
});

describe("do", () => {
  it.each<{ name: string; action: unknown; initial?: InitialTalkState }>([
    { name: "with an unknown key", action: { giveItem: "cookie" } },
    {
      name: "with an extra key",
      action: { startQuest: "missing_hat", silently: true },
    },
    { name: "without a startQuest", action: {} },
    { name: "for an unknown quest", action: { startQuest: "sleepy_tree" } },
    {
      name: "for a quest there is no room for",
      action: { startQuest: "missing_hat" },
      initial: {
        quests: {
          berry_pie: { status: "active" },
          fix_bridge: { status: "active" },
        },
      },
    },
  ])(
    "throws an error naming an action $name, and starts nothing",
    ({ action, initial }) => {
      const { state, rules } = setUp({ initial });

      expect(() => rules.do(action)).toThrow(JSON.stringify(action));

      expect(state.questStatus("missing_hat")).toBe("not_started");
    },
  );
});
