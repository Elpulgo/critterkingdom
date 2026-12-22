import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { type Facing, toward, view } from "./facing";

describe("toward", () => {
  it.each<{ name: string; from: Facing; move: Vec; want: Facing }>([
    {
      name: "walking sideways turns sideways",
      from: "down",
      move: new Vec(1, 0),
      want: "right",
    },
    {
      name: "a diagonal keeps a sideways facing it includes",
      from: "right",
      move: new Vec(1, 1),
      want: "right",
    },
    {
      name: "the same diagonal keeps a down facing too",
      from: "down",
      move: new Vec(1, 1),
      want: "down",
    },
    {
      name: "a diagonal away from the facing turns sideways on a tie",
      from: "up",
      move: new Vec(1, 1),
      want: "right",
    },
    {
      name: "walking up from sideways turns up",
      from: "left",
      move: new Vec(0, -1),
      want: "up",
    },
    {
      name: "a little past the diagonal keeps the facing",
      from: "down",
      move: new Vec(1, 0.9),
      want: "down",
    },
    {
      name: "well past the diagonal turns",
      from: "down",
      move: new Vec(1, 0.5),
      want: "right",
    },
    {
      name: "standing still keeps the facing",
      from: "right",
      move: new Vec(0, 0),
      want: "right",
    },
  ])("$name", ({ from, move, want }) => {
    expect(toward(from, move)).toBe(want);
  });
});

describe("view", () => {
  it.each<{ facing: Facing; name: string; mirrored: boolean }>([
    { facing: "down", name: "down", mirrored: false },
    { facing: "up", name: "up", mirrored: false },
    { facing: "right", name: "side", mirrored: false },
    { facing: "left", name: "side", mirrored: true },
  ])(
    "$facing shows the $name view, mirrored: $mirrored",
    ({ facing, name, mirrored }) => {
      expect(view(facing)).toEqual({ name, mirrored });
    },
  );
});
