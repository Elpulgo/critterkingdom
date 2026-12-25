import { expect, it } from "vitest";
import { DEFAULT_LOOK, fadeLook, nightLook } from "./biomes";

it("is halfway between day and night in the middle of the fade, and night after 0.4 seconds", () => {
  const night = nightLook(DEFAULT_LOOK);

  // The sun has a strength of 2 by day and 1.4 at night, and the soft light 1.5
  // and 1.2.
  const halfway = fadeLook(DEFAULT_LOOK, night, 0.2);
  expect(halfway.sun?.intensity).toBeCloseTo(1.7, 9);
  expect(halfway.hemisphere.intensity).toBeCloseTo(1.35, 9);

  const over = fadeLook(DEFAULT_LOOK, night, 0.4);
  expect(over.sun?.intensity).toBeCloseTo(1.4, 9);
  expect(over).toEqual(night);
});
