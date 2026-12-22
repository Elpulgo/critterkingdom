import { expect, it } from "vitest";
import { coatOf } from "./coats";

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
