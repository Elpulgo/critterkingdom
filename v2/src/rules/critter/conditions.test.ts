import { describe, expect, it } from "vitest";
import { active } from "./conditions";
import type { CritterWorld } from "./conditions";
import { parseSpecies } from "./species";

/** A critter that is about at any time, with the given conditions added. */
function critter(conditions: object) {
  const json = { id: "badger", habitat: "woods", likes: "nut", rarity: "rare" };
  const [species] = parseSpecies([{ ...json, ...conditions }]);
  if (!species) {
    throw new Error("no species parsed");
  }
  return species;
}

const everyCondition = {
  activeAt: ["night"],
  needsFlag: "bridge_fixed",
  needsCompanion: "fox",
};
const bridgeFixed = new Set(["bridge_fixed"]);

describe("active", () => {
  it.each<{
    name: string;
    conditions: object;
    world: CritterWorld;
    want: boolean;
  }>([
    {
      name: "a night-only critter is about at night",
      conditions: { activeAt: ["night"] },
      world: { timeOfDay: "night" },
      want: true,
    },
    {
      name: "a night-only critter hides by day",
      conditions: { activeAt: ["night"] },
      world: { timeOfDay: "day" },
      want: false,
    },
    {
      name: "a day-only critter is about by day",
      conditions: { activeAt: ["day"] },
      world: { timeOfDay: "day" },
      want: true,
    },
    {
      name: "a day-only critter hides at night",
      conditions: { activeAt: ["day"] },
      world: { timeOfDay: "night" },
      want: false,
    },
    {
      name: "a critter without activeAt is about by day",
      conditions: {},
      world: { timeOfDay: "day" },
      want: true,
    },
    {
      name: "a critter without activeAt is about at night",
      conditions: {},
      world: { timeOfDay: "night" },
      want: true,
    },
    {
      name: "a quest critter appears once its flag is set",
      conditions: { needsFlag: "bridge_fixed" },
      world: { timeOfDay: "day", flags: bridgeFixed },
      want: true,
    },
    {
      name: "a quest critter stays away while its flag is unset",
      conditions: { needsFlag: "bridge_fixed" },
      world: { timeOfDay: "day", flags: new Set(["met_owl"]) },
      want: false,
    },
    {
      name: "a quest critter stays away when no flags are set",
      conditions: { needsFlag: "bridge_fixed" },
      world: { timeOfDay: "day" },
      want: false,
    },
    {
      name: "a companion critter appears with the right companion",
      conditions: { needsCompanion: "fox" },
      world: { timeOfDay: "day", companion: "fox" },
      want: true,
    },
    {
      name: "a companion critter stays away with the wrong companion",
      conditions: { needsCompanion: "fox" },
      world: { timeOfDay: "day", companion: "firefly" },
      want: false,
    },
    {
      name: "a companion critter stays away with no companion",
      conditions: { needsCompanion: "fox" },
      world: { timeOfDay: "day" },
      want: false,
    },
    {
      name: "a critter with every condition met appears",
      conditions: everyCondition,
      world: { timeOfDay: "night", flags: bridgeFixed, companion: "fox" },
      want: true,
    },
    {
      name: "a critter with conditions stays away when only the time is wrong",
      conditions: everyCondition,
      world: { timeOfDay: "day", flags: bridgeFixed, companion: "fox" },
      want: false,
    },
    {
      name: "a critter with conditions stays away when only the flag is missing",
      conditions: everyCondition,
      world: { timeOfDay: "night", companion: "fox" },
      want: false,
    },
    {
      name: "a critter with conditions stays away when only the companion is wrong",
      conditions: everyCondition,
      world: { timeOfDay: "night", flags: bridgeFixed, companion: "firefly" },
      want: false,
    },
    {
      name: "a daily visitor appears on its day",
      conditions: { dailyVisitor: true },
      world: { timeOfDay: "day", visitor: "badger" },
      want: true,
    },
    {
      name: "a daily visitor stays away on another critter's day",
      conditions: { dailyVisitor: true },
      world: { timeOfDay: "day", visitor: "owl" },
      want: false,
    },
    {
      name: "a daily visitor stays away when there is no visitor",
      conditions: { dailyVisitor: true },
      world: { timeOfDay: "day" },
      want: false,
    },
    {
      name: "an ordinary critter is not held back by the daily visitor",
      conditions: {},
      world: { timeOfDay: "day", visitor: "owl" },
      want: true,
    },
    {
      name: "a night-only daily visitor still hides by day on its day",
      conditions: { activeAt: ["night"], dailyVisitor: true },
      world: { timeOfDay: "day", visitor: "badger" },
      want: false,
    },
    {
      name: "a night-only daily visitor appears at night on its day",
      conditions: { activeAt: ["night"], dailyVisitor: true },
      world: { timeOfDay: "night", visitor: "badger" },
      want: true,
    },
  ])("$name", ({ conditions, world, want }) => {
    expect(active(critter(conditions), world)).toBe(want);
  });
});
