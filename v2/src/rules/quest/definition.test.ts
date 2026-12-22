import { describe, expect, it } from "vitest";
import { parseQuest } from "./definition";
import type { Step } from "./definition";

const talkToMole = { type: "talk", npc: "mole" };

/** A whole parsed step from the parts that are not empty. */
function step(parts: Partial<Step> & Pick<Step, "type">): Step {
  return {
    target: "",
    item: "",
    count: 0,
    npc: "",
    enemy: "",
    critter: "",
    room: "",
    companion: "",
    time: undefined,
    icon: "",
    countHeld: false,
    ...parts,
  };
}

describe("parseQuest", () => {
  it("reads the missing hat quest of docs/PLAN.md, Appendix A", () => {
    const quest = parseQuest({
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

    expect(quest).toEqual({
      id: "missing_hat",
      giver: "grandma_hedgehog",
      main: false,
      title: { en: "The Missing Hat", sv: "Den försvunna hatten" },
      steps: [
        step({ type: "goto", target: "meadow", icon: "footsteps" }),
        step({ type: "collect", item: "grandmas_hat", count: 1, icon: "hat" }),
        step({ type: "talk", npc: "grandma_hedgehog", icon: "speech" }),
      ],
      reward: { sticker: "hat_hero", item: "cookie" },
    });
  });

  it.each<{ name: string; quest: object; want: boolean }>([
    { name: "main true is a main quest", quest: { main: true }, want: true },
    { name: "main false is a side quest", quest: { main: false }, want: false },
    { name: "no main key is a side quest", quest: {}, want: false },
  ])("$name", ({ quest, want }) => {
    const parsed = parseQuest({ id: "tree", steps: [talkToMole], ...quest });

    expect(parsed.main).toBe(want);
  });

  it("reads all nine step types, and an omitted count means one", () => {
    const quest = parseQuest({
      id: "grand_tour",
      steps: [
        { type: "talk", npc: "mole" },
        { type: "goto", target: "pond" },
        { type: "collect", item: "berry", count: 5 },
        { type: "collect", item: "acorn" },
        { type: "deliver", item: "plank", npc: "beaver", count: 3 },
        { type: "deliver", item: "letter", npc: "owl" },
        { type: "befriend", critter: "firefly" },
        { type: "find", target: "lost_key" },
        { type: "puzzle", room: "mirror_room" },
        { type: "defeat", enemy: "sulky_slime", count: 3, icon: "stick" },
        { type: "defeat", enemy: "grumpy_bee" },
        { type: "clear", room: "cellar" },
      ],
    });

    expect(quest.steps).toEqual([
      step({ type: "talk", npc: "mole" }),
      step({ type: "goto", target: "pond" }),
      step({ type: "collect", item: "berry", count: 5 }),
      step({ type: "collect", item: "acorn", count: 1 }),
      step({ type: "deliver", item: "plank", npc: "beaver", count: 3 }),
      step({ type: "deliver", item: "letter", npc: "owl", count: 1 }),
      step({ type: "befriend", critter: "firefly" }),
      step({ type: "find", target: "lost_key" }),
      step({ type: "puzzle", room: "mirror_room" }),
      step({ type: "defeat", enemy: "sulky_slime", count: 3, icon: "stick" }),
      step({ type: "defeat", enemy: "grumpy_bee", count: 1 }),
      step({ type: "clear", room: "cellar" }),
    ]);
  });

  it("lets a first collect step count held items and a talk step name a companion and a time", () => {
    const quest = parseQuest({
      id: "scared_mouse",
      steps: [
        { type: "collect", item: "glow_seed", count: 4, count_held: true },
        { type: "talk", npc: "pip_mouse", companion: "firefly", time: "night" },
        { type: "talk", npc: "pip_mouse", time: "day" },
      ],
    });

    expect(quest.steps).toEqual([
      step({ type: "collect", item: "glow_seed", count: 4, countHeld: true }),
      step({
        type: "talk",
        npc: "pip_mouse",
        companion: "firefly",
        time: "night",
      }),
      step({ type: "talk", npc: "pip_mouse", time: "day" }),
    ]);
  });

  it.each<{ name: string; quest: object; want: string }>([
    {
      name: "a missing id",
      quest: { steps: [talkToMole] },
      want: "quest: missing id",
    },
    {
      name: "an empty list of steps",
      quest: { id: "q", steps: [] },
      want: 'quest "q": no steps',
    },
    {
      name: "a quest without steps",
      quest: { id: "q" },
      want: 'quest "q": no steps',
    },
    {
      name: "count_held on a first step that is not a collect step",
      quest: { id: "q", steps: [{ ...talkToMole, count_held: true }] },
      want: `quest "q" step 0: count_held is only for a quest's first step, and only a collect step`,
    },
  ])("rejects $name", ({ quest, want }) => {
    expect(() => parseQuest(quest)).toThrow(new Error(want));
  });

  // Each broken step comes after a valid first one, so it is step 1.
  it.each<{ name: string; broken: object; want: string }>([
    {
      name: "an unknown type",
      broken: { type: "dance", npc: "mole" },
      want: 'unknown type "dance"',
    },
    {
      name: "a talk step without an npc",
      broken: { type: "talk" },
      want: "talk step missing npc",
    },
    {
      name: "a goto step without a target",
      broken: { type: "goto" },
      want: "goto step missing target",
    },
    {
      name: "a collect step without an item",
      broken: { type: "collect", count: 2 },
      want: "collect step missing item",
    },
    {
      name: "a deliver step without an item",
      broken: { type: "deliver", npc: "owl" },
      want: "deliver step missing item",
    },
    {
      name: "a deliver step without an npc",
      broken: { type: "deliver", item: "letter" },
      want: "deliver step missing npc",
    },
    {
      name: "a befriend step without a critter",
      broken: { type: "befriend" },
      want: "befriend step missing critter",
    },
    {
      name: "a find step without a target",
      broken: { type: "find" },
      want: "find step missing target",
    },
    {
      name: "a puzzle step without a room",
      broken: { type: "puzzle" },
      want: "puzzle step missing room",
    },
    {
      name: "a defeat step without an enemy",
      broken: { type: "defeat", count: 3 },
      want: "defeat step missing enemy",
    },
    {
      name: "a clear step without a room",
      broken: { type: "clear" },
      want: "clear step missing room",
    },
    {
      name: "a negative count",
      broken: { type: "collect", item: "berry", count: -2 },
      want: "negative count -2",
    },
    {
      name: "a count on a step that is not counted",
      broken: { type: "goto", target: "pond", count: 2 },
      want: "goto step does not take a count",
    },
    {
      name: "count_held on a collect step that is not the first",
      broken: { type: "collect", item: "berry", count_held: true },
      want:
        "count_held is only for a quest's first step, and only a collect step",
    },
    {
      name: "a talk step at an unknown time",
      broken: { type: "talk", npc: "pip_mouse", time: "evening" },
      want: 'talk step has unknown time "evening", want "day" or "night"',
    },
    {
      name: "a talk step at a capitalised time",
      broken: { type: "talk", npc: "pip_mouse", time: "Night" },
      want: 'talk step has unknown time "Night", want "day" or "night"',
    },
  ])("rejects $name, naming the step", ({ broken, want }) => {
    const quest = { id: "q", steps: [talkToMole, broken] };

    expect(() => parseQuest(quest)).toThrow(
      new Error(`quest "q" step 1: ${want}`),
    );
  });

  // Each step has the ids it needs, so the only mistake is the companion or
  // the time added to it.
  it.each<{ type: string; ids: object }>([
    { type: "goto", ids: { target: "pond" } },
    { type: "collect", ids: { item: "berry" } },
    { type: "deliver", ids: { item: "letter", npc: "owl" } },
    { type: "befriend", ids: { critter: "firefly" } },
    { type: "find", ids: { target: "lost_key" } },
    { type: "puzzle", ids: { room: "mirror_room" } },
    { type: "defeat", ids: { enemy: "grumpy_bee" } },
    { type: "clear", ids: { room: "cellar" } },
  ])("rejects a companion or a time on a $type step", ({ type, ids }) => {
    const parseWith = (extra: object) =>
      parseQuest({ id: "q", steps: [talkToMole, { type, ...ids, ...extra }] });

    expect(() => parseWith({ companion: "firefly" })).toThrow(
      new Error(`quest "q" step 1: ${type} step does not take a companion`),
    );
    expect(() => parseWith({ time: "night" })).toThrow(
      new Error(`quest "q" step 1: ${type} step does not take a time`),
    );
  });

  it("rejects half a count, naming the field", () => {
    const steps = [{ type: "collect", item: "berry", count: 1.5 }];

    expect(() => parseQuest({ id: "q", steps })).toThrow(
      new Error(
        'quest "q": field "steps[0].count" is 1.5, want a whole number',
      ),
    );
  });
});
