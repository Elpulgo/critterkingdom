import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { hurtBox, overlap, swingBox } from "./boxes";

function rect(minX: number, minY: number, maxX: number, maxY: number): Rect {
  return new Rect(new Vec(minX, minY), new Vec(maxX, maxY));
}

describe("a hurt-box", () => {
  it("is the middle 60% of the sprite box", () => {
    expect(hurtBox(rect(0, 0, 1.25, 0.625))).toEqual(rect(0.25, 0.125, 1, 0.5));
  });
});

describe("a swing box", () => {
  const swing = swingBox(new Vec(6.25, 6.25), new Vec(1, 0), 0.75);

  it("is a quarter of a unit wider than the stick on every side", () => {
    expect(swing).toEqual(rect(6, 5.625, 7.25, 6.875));
  });

  it.each([
    {
      name: "hits an enemy standing beside the stick's line",
      sprite: rect(6.5, 5.25, 7.5, 6.25),
      want: true,
    },
    {
      name: "hits an enemy standing just past the stick's tip",
      sprite: rect(7, 5.75, 8, 6.75),
      want: true,
    },
    {
      name: "misses an enemy too far to the side",
      sprite: rect(6.875, 7, 7.875, 8),
      want: false,
    },
    {
      name: "misses an enemy behind the player",
      sprite: rect(4.375, 5.75, 5.375, 6.75),
      want: false,
    },
  ])("$name", ({ sprite, want }) => {
    expect(overlap(swing, hurtBox(sprite))).toBe(want);
  });
});

describe("two boxes", () => {
  const box = rect(0.625, 0.625, 1.25, 1.25);

  it.each([
    {
      name: "overlap when their insides do",
      other: rect(0.9375, 0.9375, 1.5625, 1.5625),
      want: true,
    },
    {
      name: "overlap when one is inside the other",
      other: rect(0.75, 0.75, 1.125, 1.125),
      want: true,
    },
    {
      name: "overlap when they only share an edge",
      other: rect(1.25, 0.625, 1.875, 1.25),
      want: true,
    },
    {
      name: "overlap when they only share a corner",
      other: rect(1.25, 1.25, 1.875, 1.875),
      want: true,
    },
    {
      name: "do not overlap with a gap along x",
      other: rect(1.3125, 0.625, 1.875, 1.25),
      want: false,
    },
    {
      name: "do not overlap with a gap along y",
      other: rect(0.625, 1.3125, 1.25, 1.875),
      want: false,
    },
  ])("$name", ({ other, want }) => {
    expect(overlap(box, other)).toBe(want);
    expect(overlap(other, box)).toBe(want);
  });
});
