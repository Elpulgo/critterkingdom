import { describe, expect, it } from "vitest";
import { Rect, Vec } from "./geom";

describe("Vec", () => {
  it("normalizes the zero vector to the zero vector", () => {
    expect(new Vec(0, 0).normalized()).toEqual(new Vec(0, 0));
  });

  it.each([
    { name: "keeps a shorter vector", limit: 6, want: new Vec(3, -4) },
    {
      name: "keeps a vector exactly at the limit",
      limit: 5,
      want: new Vec(3, -4),
    },
    {
      name: "shortens a longer vector along its direction",
      limit: 2.5,
      want: new Vec(1.5, -2),
    },
  ])("clampLen $name", ({ limit, want }) => {
    const got = new Vec(3, -4).clampLen(limit);
    expect(got.x).toBeCloseTo(want.x, 10);
    expect(got.y).toBeCloseTo(want.y, 10);
  });
});

describe("Rect", () => {
  const rect = new Rect(new Vec(10, 20), new Vec(30, 60));

  it.each([
    { name: "a point inside", p: new Vec(15, 40), closest: new Vec(15, 40) },
    { name: "the top left corner", p: rect.min, closest: new Vec(10, 20) },
    { name: "the bottom right corner", p: rect.max, closest: new Vec(30, 60) },
  ])("contains $name and clamps it to itself", ({ p, closest }) => {
    expect(rect.contains(p)).toBe(true);
    expect(rect.clamp(p)).toEqual(closest);
  });

  it.each([
    { name: "left", p: new Vec(9, 40), closest: new Vec(10, 40) },
    { name: "right", p: new Vec(31, 40), closest: new Vec(30, 40) },
    { name: "above", p: new Vec(15, 19), closest: new Vec(15, 20) },
    { name: "below", p: new Vec(15, 61), closest: new Vec(15, 60) },
  ])(
    "does not contain a point $name and clamps it onto that edge",
    ({ p, closest }) => {
      expect(rect.contains(p)).toBe(false);
      expect(rect.clamp(p)).toEqual(closest);
    },
  );
});
