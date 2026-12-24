import { expect, it } from "vitest";
import { profileFor } from "./preset";

const explorer = {
  enemies: "explorer",
  helperArrow: false,
  hints: "fewer",
  tapToWalk: false,
};

it.each([
  {
    name: "Little Explorer gets easier enemies, the arrow, more hints and tap-to-walk",
    preset: "little-explorer",
    want: {
      enemies: "little-explorer",
      helperArrow: true,
      hints: "more",
      tapToWalk: true,
    },
  },
  {
    name: "Explorer gets base enemies, no arrow, fewer hints and no tap-to-walk",
    preset: "explorer",
    want: explorer,
  },
  {
    name: "a preset the game does not know plays as Explorer",
    preset: "tiny-explorer",
    want: explorer,
  },
])("$name", ({ preset, want }) => {
  expect(profileFor(preset)).toEqual(want);
});
