import { describe, expect, it } from "vitest";
import { parseQuest } from "../quest/definition";
import type { InitialTalkState } from "./talkState";
import { createTalkState } from "./talkState";

/** A quest of three steps. */
function quest(id: string, main: boolean) {
  const talk = { type: "talk", npc: "fox" };
  return parseQuest({ id, main, steps: [talk, talk, talk] });
}

const quests = [
  quest("sleepy_tree", true),
  quest("north_star", true),
  quest("missing_hat", false),
  quest("berry_pie", false),
  quest("lost_kite", false),
];

function stateFrom(initial?: InitialTalkState) {
  const state = createTalkState(quests, initial);
  /** Where every quest stands. */
  const standings = () =>
    quests.map(({ id }) => [id, state.questStatus(id), state.questStep(id)]);
  return { state, standings };
}

describe("startQuest", () => {
  it.each<{ name: string; id: string; initial: InitialTalkState }>([
    { name: "a side quest in a new game", id: "missing_hat", initial: {} },
    {
      name: "a second side quest",
      id: "missing_hat",
      initial: { quests: { berry_pie: { status: "active" } } },
    },
    {
      name: "a side quest beside the main quest",
      id: "missing_hat",
      initial: {
        quests: {
          sleepy_tree: { status: "active" },
          berry_pie: { status: "active" },
        },
      },
    },
    {
      name: "a main quest beside two side quests",
      id: "sleepy_tree",
      initial: {
        quests: {
          berry_pie: { status: "active" },
          lost_kite: { status: "active" },
        },
      },
    },
    {
      name: "a main quest once the other one is done",
      id: "sleepy_tree",
      initial: { quests: { north_star: { status: "done" } } },
    },
  ])("makes $name active on its first step", ({ id, initial }) => {
    const { state } = stateFrom(initial);
    expect(state.canStart(id)).toBe(true);

    state.startQuest(id);

    expect(state.questStatus(id)).toBe("active");
    expect(state.questStep(id)).toBe(0);
  });

  it.each<{
    name: string;
    id: string;
    initial: InitialTalkState;
    reason: string;
  }>([
    {
      name: "an unknown quest",
      id: "lost_bell",
      initial: {},
      reason: 'quest "lost_bell": unknown quest',
    },
    {
      name: "a quest that is already active",
      id: "missing_hat",
      initial: { quests: { missing_hat: { status: "active", step: 2 } } },
      reason: 'quest "missing_hat": already active',
    },
    {
      name: "a quest that is done",
      id: "missing_hat",
      initial: { quests: { missing_hat: { status: "done" } } },
      reason: 'quest "missing_hat": already done',
    },
    {
      name: "a second main quest",
      id: "sleepy_tree",
      initial: { quests: { north_star: { status: "active" } } },
      reason: 'quest "sleepy_tree": too many active main quests',
    },
    {
      name: "a third side quest",
      id: "missing_hat",
      initial: {
        quests: {
          berry_pie: { status: "active" },
          lost_kite: { status: "active", step: 1 },
        },
      },
      reason: 'quest "missing_hat": too many active side quests',
    },
  ])("refuses $name and changes nothing", ({ id, initial, reason }) => {
    const { state, standings } = stateFrom(initial);
    const before = standings();
    expect(state.canStart(id)).toBe(false);

    expect(() => state.startQuest(id)).toThrow(reason);

    expect(standings()).toEqual(before);
  });
});
