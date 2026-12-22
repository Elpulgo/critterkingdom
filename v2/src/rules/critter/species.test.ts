import { describe, expect, it } from "vitest";
import { parseSpecies } from "./species";

const frog = {
  id: "frog",
  habitat: "pond",
  likes: "berry",
  rarity: "common",
};

const owl = {
  id: "owl",
  name: { en: "Owl", sv: "Uggla" },
  habitat: "forest",
  activeAt: ["night"],
  likes: "seed",
  rarity: "rare",
  sprite: "critters/owl",
  ability: "point",
  fact: { en: "Owls fly silently.", sv: "Ugglor flyger tyst." },
  needsFlag: "bridge_fixed",
  needsCompanion: "firefly",
  dailyVisitor: true,
};

describe("parseSpecies", () => {
  // The change is applied to the owl, which comes after a valid frog. A field
  // changed to undefined is missing from the file.
  it.each<{ name: string; change: Record<string, unknown>; want: string }>([
    {
      name: "a duplicate id",
      change: { id: "frog" },
      want: 'critter "frog": duplicate id',
    },
    {
      name: "an unknown rarity",
      change: { rarity: "legendary" },
      want: 'critter "owl": unknown rarity "legendary"',
    },
    {
      name: "an unknown time of day",
      change: { activeAt: ["dusk"] },
      want: 'critter "owl": unknown activeAt "dusk"',
    },
    {
      name: "a missing id, by its position",
      change: { id: undefined },
      want: "critter 1: missing id",
    },
    {
      name: "a missing habitat",
      change: { habitat: undefined },
      want: 'critter "owl": missing habitat',
    },
    {
      name: "a missing snack",
      change: { likes: undefined },
      want: 'critter "owl": missing likes',
    },
    {
      name: "text for the list of times",
      change: { activeAt: "night" },
      want: 'critter "owl": field "activeAt" is a string, want a list',
    },
  ])("rejects $name, naming the critter", ({ change, want }) => {
    const file = JSON.stringify([frog, { ...owl, ...change }]);

    expect(() => parseSpecies(JSON.parse(file))).toThrow(new Error(want));
  });

  it("gives every species in file order, about at any time without activeAt", () => {
    expect(parseSpecies([owl, frog])).toEqual([
      owl,
      {
        ...frog,
        name: { en: "", sv: "" },
        activeAt: [],
        sprite: "",
        ability: "",
        fact: { en: "", sv: "" },
        needsFlag: "",
        needsCompanion: "",
        dailyVisitor: false,
      },
    ]);
  });
});
