import { describe, expect, it } from "vitest";
import { shootsSparkle, weaponDamage, weaponInUse } from "./weapons";

describe("the weapon in use", () => {
  // As v1's table, but the critter owns the Stick from the start, so no weapon
  // and a weapon that the game does not know both leave the Stick in use.
  it.each<{ name: string; owned: string[]; want: string }>([
    { name: "the Stick when no other is owned", owned: [], want: "stick" },
    {
      name: "the Sturdy Stick once it is owned",
      owned: ["sturdy_stick"],
      want: "sturdy_stick",
    },
    {
      name: "the Sparkle Wand after the Sturdy Stick",
      owned: ["sturdy_stick", "sparkle_wand"],
      want: "sparkle_wand",
    },
    {
      name: "the Sparkle Wand also when the Sturdy Stick was won later",
      owned: ["sparkle_wand", "sturdy_stick"],
      want: "sparkle_wand",
    },
    {
      name: "the Stick beside a weapon from a newer save",
      owned: ["golden_branch"],
      want: "stick",
    },
  ])("is, with none chosen, $name", ({ owned, want }) => {
    expect(weaponInUse(owned, undefined)).toBe(want);
  });

  it.each<{ name: string; chosen: string; want: string }>([
    {
      name: "an older one chosen",
      chosen: "sturdy_stick",
      want: "sturdy_stick",
    },
    { name: "the Stick chosen", chosen: "stick", want: "stick" },
    {
      name: "the newest owned when the chosen one is not owned",
      chosen: "golden_branch",
      want: "sparkle_wand",
    },
  ])("is $name", ({ chosen, want }) => {
    expect(weaponInUse(["sturdy_stick", "sparkle_wand"], chosen)).toBe(want);
  });
});

describe("the damage of a swing", () => {
  it.each<{ name: string; weapon: string; want: number }>([
    { name: "1 for the Stick", weapon: "stick", want: 1 },
    { name: "2 for the Sturdy Stick", weapon: "sturdy_stick", want: 2 },
    { name: "2 for the Sparkle Wand", weapon: "sparkle_wand", want: 2 },
    { name: "1 without a weapon", weapon: "", want: 1 },
    {
      name: "1 for a weapon from a newer save",
      weapon: "golden_branch",
      want: 1,
    },
  ])("is $name", ({ weapon, want }) => {
    expect(weaponDamage(weapon)).toBe(want);
  });
});

describe("a swing that shoots a sparkle", () => {
  it.each<{ name: string; weapon: string; want: boolean }>([
    { name: "comes from the Sparkle Wand", weapon: "sparkle_wand", want: true },
    { name: "does not come from the Stick", weapon: "stick", want: false },
    {
      name: "does not come from the Sturdy Stick",
      weapon: "sturdy_stick",
      want: false,
    },
    { name: "needs a weapon", weapon: "", want: false },
    {
      name: "does not come from a weapon of a newer save",
      weapon: "golden_branch",
      want: false,
    },
  ])("$name", ({ weapon, want }) => {
    expect(shootsSparkle(weapon)).toBe(want);
  });
});
