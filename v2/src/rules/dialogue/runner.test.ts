import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Action, Condition, Line } from "./dialogue";
import { parseDialogue } from "./dialogue";
import type { Actions, Conditions, Runner } from "./runner";
import { DialogueError, startDialogue } from "./runner";

/** The dialogue file of docs/PLAN.md, Appendix A, which v1's tests read too. */
const appendixA = fileURLToPath(
  new URL(
    "../../../../internal/dialogue/testdata/grandma_hedgehog.json",
    import.meta.url,
  ),
);

function parseAppendixA() {
  return parseDialogue(JSON.parse(readFileSync(appendixA, "utf8")));
}

/**
 * An in-memory stand-in for the quest system, which v2 does not have yet. It
 * reads {"quest": ..., "is": ...} conditions and {"startQuest": ...} and
 * {"finishQuest": ...} actions, and throws on any other. A quest without a
 * state is "not_started".
 */
class QuestStates implements Conditions, Actions {
  readonly states: Record<string, string>;

  constructor(states: Record<string, string> = {}) {
    this.states = { ...states };
  }

  holds(condition: Condition): boolean {
    const { quest, is } = condition as { quest?: string; is?: string };
    if (!quest) {
      throw new Error("unknown condition");
    }
    return (this.states[quest] ?? "not_started") === is;
  }

  do(action: Action): void {
    const { startQuest, finishQuest } = action as {
      startQuest?: string;
      finishQuest?: string;
    };
    if (startQuest) {
      this.states[startQuest] = "started";
    } else if (finishQuest) {
      this.states[finishQuest] = "done";
    } else {
      throw new Error("unknown action");
    }
  }
}

/** Starts a conversation in which conditions and actions share the quests. */
function start(json: unknown, quests = new QuestStates()): Runner {
  return startDialogue(parseDialogue(json), quests, quests);
}

/** The error that act throws; fails the test when it throws none. */
function errorOf(act: () => unknown): unknown {
  try {
    act();
  } catch (error) {
    return error;
  }
  throw new Error("expected an error");
}

describe("startDialogue", () => {
  const grandma = {
    npc: "grandma_hedgehog",
    nodes: {
      both_found: {
        if: [
          { quest: "missing_hat", is: "done" },
          { quest: "lost_bell", is: "done" },
        ],
        lines: [{ text: "grandma.both", face: "happy" }],
      },
      hat_found: {
        if: [{ quest: "missing_hat", is: "done" }],
        lines: [{ text: "grandma.hat.done", face: "happy" }],
      },
      chatter: {
        if: [],
        lines: [{ text: "grandma.chatter", face: "neutral" }],
      },
    },
  };

  it.each<{ name: string; quests: Record<string, string>; want: Line }>([
    {
      name: "the first node in file order when its conditions hold",
      quests: { missing_hat: "done", lost_bell: "done" },
      want: { text: "grandma.both", face: "happy" },
    },
    {
      name: "the next node when only one of the first node's two conditions holds",
      quests: { missing_hat: "done" },
      want: { text: "grandma.hat.done", face: "happy" },
    },
    {
      name: "the fallback when only the second condition of the first node holds",
      quests: { lost_bell: "done" },
      want: { text: "grandma.chatter", face: "neutral" },
    },
    {
      name: "the fallback when nothing else holds",
      quests: {},
      want: { text: "grandma.chatter", face: "neutral" },
    },
  ])("starts at $name", ({ quests, want }) => {
    expect(start(grandma, new QuestStates(quests)).line()).toEqual(want);
  });

  it("never starts at a node without an if key", () => {
    const runner = start({
      npc: "fox",
      nodes: {
        reply: { lines: [{ text: "fox.reply", face: "happy" }] },
        hello: {
          if: [],
          lines: [{ text: "fox.hello", face: "neutral" }],
          choices: [{ text: "ui.yes", icon: "check", goto: "reply" }],
        },
      },
    });

    expect(runner.line()).toEqual({ text: "fox.hello", face: "neutral" });
  });

  it("has nothing to say in the Appendix A dialogue once the quest is started", () => {
    const quests = new QuestStates({ missing_hat: "started" });

    const error = errorOf(() =>
      startDialogue(parseAppendixA(), quests, quests),
    );

    expect(error).toBeInstanceOf(DialogueError);
    expect(error).toMatchObject({ reason: "no_entry" });
  });

  it("passes on a failing condition, naming the dialogue, the node and the condition", () => {
    const error = errorOf(() =>
      start({
        npc: "fox",
        nodes: {
          rainy: {
            if: [{ quest: "berries", is: "not_started" }, { weather: "rain" }],
            lines: [{ text: "fox.rain" }],
          },
          chatter: { if: [], lines: [{ text: "fox.chatter" }] },
        },
      }),
    );

    expect(error).not.toBeInstanceOf(DialogueError);
    expect(error).toMatchObject({
      message: 'dialogue "fox": node "rainy": condition 1: unknown condition',
    });
  });
});

describe("Runner", () => {
  it("plays the Appendix A conversation to its end when the player says yes", () => {
    const quests = new QuestStates();
    const runner = startDialogue(parseAppendixA(), quests, quests);
    expect(runner.line()).toEqual({ text: "grandma.hat.1", face: "sad" });
    expect(runner.choices()).toEqual([]);

    runner.advance();
    expect(runner.line()).toEqual({ text: "grandma.hat.2", face: "neutral" });
    expect(runner.choices()).toMatchObject([
      { text: "ui.yes", icon: "check" },
      { text: "ui.later", icon: "cross" },
    ]);

    runner.choose(0);
    expect(quests.states).toEqual({ missing_hat: "started" });
    expect(runner.line()).toEqual({
      text: "grandma.hat.thanks",
      face: "happy",
    });
    expect(runner.done()).toBe(false);

    runner.advance();
    expect(runner.done()).toBe(true);
  });

  it.each<{
    name: string;
    choice: number;
    quests: Record<string, string>;
    done: boolean;
    line: Line | undefined;
  }>([
    {
      name: "runs a choice's actions in order and goes to its node",
      choice: 0,
      quests: { berries: "done" },
      done: false,
      line: { text: "fox.thanks", face: "happy" },
    },
    {
      name: "ends the conversation on goto end, without any action",
      choice: 1,
      quests: {},
      done: true,
      line: undefined,
    },
  ])("$name", ({ choice, quests: wantQuests, done, line }) => {
    const quests = new QuestStates();
    const runner = start(
      {
        npc: "fox",
        nodes: {
          ask: {
            if: [],
            lines: [{ text: "fox.ask", face: "neutral" }],
            choices: [
              {
                text: "ui.yes",
                icon: "check",
                do: [{ startQuest: "berries" }, { finishQuest: "berries" }],
                goto: "after",
              },
              { text: "ui.later", icon: "cross", goto: "end" },
            ],
          },
          // Its condition never holds: a goto lands on it anyway.
          after: {
            if: [{ quest: "berries", is: "never" }],
            lines: [{ text: "fox.thanks", face: "happy" }],
          },
        },
      },
      quests,
    );

    runner.choose(choice);

    expect(quests.states).toEqual(wantQuests);
    expect(runner.done()).toBe(done);
    expect(runner.line()).toEqual(line);
  });

  it("ends the conversation on a choice without a goto", () => {
    const runner = start({
      npc: "fox",
      nodes: {
        ask: {
          if: [],
          lines: [{ text: "fox.ask" }],
          choices: [{ text: "ui.ok", icon: "check" }],
        },
      },
    });

    runner.choose(0);

    expect(runner.done()).toBe(true);
  });

  const toFirstLine = () => {};
  const toQuestion = (runner: Runner) => runner.advance();
  const toEnd = (runner: Runner) => {
    runner.advance();
    runner.choose(1);
  };

  it.each<{
    name: string;
    prepare: (runner: Runner) => void;
    act: (runner: Runner) => void;
    error: object;
    line: string | undefined;
    choices: number;
    done: boolean;
  }>([
    {
      name: "advancing on a question",
      prepare: toQuestion,
      act: (runner) => runner.advance(),
      error: { reason: "choice_required" },
      line: "fox.ask.2",
      choices: 2,
      done: false,
    },
    {
      name: "a choice with a failing action",
      prepare: toQuestion,
      act: (runner) => runner.choose(0),
      error: {
        message:
          'dialogue "fox": node "ask": choice 0: action 0: unknown action',
      },
      line: "fox.ask.2",
      choices: 2,
      done: false,
    },
    {
      name: "a choice past the last",
      prepare: toQuestion,
      act: (runner) => runner.choose(2),
      error: { reason: "no_such_choice" },
      line: "fox.ask.2",
      choices: 2,
      done: false,
    },
    {
      name: "a negative choice",
      prepare: toQuestion,
      act: (runner) => runner.choose(-1),
      error: { reason: "no_such_choice" },
      line: "fox.ask.2",
      choices: 2,
      done: false,
    },
    {
      name: "choosing on a line without choices",
      prepare: toFirstLine,
      act: (runner) => runner.choose(0),
      error: { reason: "no_such_choice" },
      line: "fox.ask.1",
      choices: 0,
      done: false,
    },
    {
      name: "advancing after the end",
      prepare: toEnd,
      act: (runner) => runner.advance(),
      error: { reason: "done" },
      line: undefined,
      choices: 0,
      done: true,
    },
    {
      name: "choosing after the end",
      prepare: toEnd,
      act: (runner) => runner.choose(0),
      error: { reason: "done" },
      line: undefined,
      choices: 0,
      done: true,
    },
  ])(
    "refuses $name and stays where it was",
    ({ prepare, act, error, line, choices, done }) => {
      const runner = start({
        npc: "fox",
        nodes: {
          ask: {
            if: [],
            lines: [{ text: "fox.ask.1" }, { text: "fox.ask.2" }],
            choices: [
              {
                text: "ui.yes",
                icon: "check",
                // An action that QuestStates does not know, so it throws.
                do: [{ dance: "jig" }],
                goto: "after",
              },
              { text: "ui.later", icon: "cross", goto: "end" },
            ],
          },
          after: { lines: [{ text: "fox.thanks" }] },
        },
      });
      prepare(runner);

      expect(errorOf(() => act(runner))).toMatchObject(error);

      expect(runner.line()?.text).toBe(line);
      expect(runner.choices()).toHaveLength(choices);
      expect(runner.done()).toBe(done);
    },
  );
});
