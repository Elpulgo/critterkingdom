import { expect, it } from "vitest";
import { SPECIES } from "./avatar";
import { coatOf, coatsOf } from "./coats";

const foxOrange = { id: "orange", fur: 0xf77622, outline: 0xbe4a2f };
const bunnyCream = { id: "cream", fur: 0xead4aa, outline: 0xc28569 };
const pink = { id: "pink", fur: 0xf6757a, outline: 0xb55088 };

it.each([
  {
    name: "an unknown species is drawn as the fox in its first coat",
    species: "dragon",
    coatId: "pink",
    want: foxOrange,
  },
  {
    name: "an unknown coat gives the species' first coat",
    species: "bunny",
    coatId: "#ff0000",
    want: bunnyCream,
  },
  {
    name: "an empty coat gives the species' first coat",
    species: "bunny",
    coatId: "",
    want: bunnyCream,
  },
  {
    name: "a known coat is kept",
    species: "hedgehog",
    coatId: "pink",
    want: pink,
  },
])("$name", ({ species, coatId, want }) => {
  expect(coatOf(species, coatId)).toEqual(want);
});

it("offers every playable species its own coat first and then the three shared ones", () => {
  const offered = SPECIES.map((species) => [
    species,
    ...coatsOf(species).map(({ id }) => id),
  ]);

  expect(offered).toEqual([
    ["fox", "orange", "grey", "pink", "yellow"],
    ["bunny", "cream", "grey", "pink", "yellow"],
    ["hedgehog", "brown", "grey", "pink", "yellow"],
    ["horse", "chestnut", "grey", "pink", "yellow"],
    ["pony", "white", "grey", "pink", "yellow"],
    ["doll_star", "blue", "grey", "pink", "yellow"],
    ["doll_dancer", "plum", "grey", "pink", "yellow"],
    ["doll_explorer", "green", "grey", "pink", "yellow"],
    ["emberpup", "red", "grey", "pink", "yellow"],
    ["puddlefin", "blue", "grey", "pink", "yellow"],
    ["leafling", "brown", "grey", "pink", "yellow"],
    ["zapbug", "purple", "grey", "pink", "yellow"],
  ]);
});

it("offers an unknown species the fox's coats", () => {
  expect(coatsOf("dragon").map(({ id }) => id)).toEqual([
    "orange",
    "grey",
    "pink",
    "yellow",
  ]);
});
