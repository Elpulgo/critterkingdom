import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import type { TapTarget } from "../input/commands";
import { groundPoint, pickTarget, type Ray } from "./tapPick";

describe("the ground under a tap", () => {
  it.each([
    {
      name: "is right below a ray that points straight down",
      ray: {
        origin: { x: 3, y: 10, z: 5 },
        direction: { x: 0, y: -1, z: 0 },
      },
      want: new Vec(3, 5),
    },
    {
      name: "is where a slanted ray comes down",
      ray: {
        origin: { x: 4, y: 6, z: 12 },
        direction: { x: 0.5, y: -2, z: -1 },
      },
      want: new Vec(5.5, 9),
    },
    {
      name: "is nowhere for a level ray",
      ray: {
        origin: { x: 4, y: 6, z: 12 },
        direction: { x: 0, y: 0, z: -1 },
      },
      want: undefined,
    },
    {
      name: "is nowhere for a ray that points upwards",
      ray: {
        origin: { x: 4, y: 6, z: 12 },
        direction: { x: 0, y: 1, z: -1 },
      },
      want: undefined,
    },
  ])("$name", ({ ray, want }) => {
    expect(groundPoint(ray)).toEqual(want);
  });
});

describe("the target of a tap", () => {
  const villager: TapTarget = {
    id: "grandma",
    kind: "villager",
    pos: new Vec(5, 8),
  };

  /** The line of sight from an eye at (5, 9, 16) through a point. */
  function sightThrough(x: number, y: number, z: number): Ray {
    return {
      origin: { x: 5, y: 9, z: 16 },
      direction: { x: x - 5, y: y - 9, z: z - 16 },
    };
  }

  it.each([
    { where: "on its body, above its feet", x: 5, y: 1, hit: true },
    { where: "just inside its left side", x: 4.4, y: 1, hit: true },
    { where: "past its left side", x: 4.35, y: 1, hit: false },
    { where: "just inside its right side", x: 5.6, y: 1, hit: true },
    { where: "past its right side", x: 5.65, y: 1, hit: false },
    { where: "on the top of its head", x: 5, y: 1.45, hit: true },
    { where: "over its head", x: 5, y: 1.55, hit: false },
    { where: "just under its feet", x: 5, y: -0.1, hit: true },
    { where: "further below its feet", x: 5, y: -0.15, hit: false },
  ])("a tap $where picks the villager: $hit", ({ x, y, hit }) => {
    expect(pickTarget(sightThrough(x, y, 8), [villager])).toBe(
      hit ? villager : undefined,
    );
  });

  it.each([
    { where: "on its forehead", y: 2, hit: true },
    { where: "over its head", y: 2.4, hit: false },
    { where: "further below its feet", y: -0.15, hit: false },
  ])(
    "a tap $where picks a villager that is drawn 1.5557 times as tall: $hit",
    ({ y, hit }) => {
      expect(pickTarget(sightThrough(5, y, 8), [villager], 1.5557)).toBe(
        hit ? villager : undefined,
      );
    },
  );

  it("is never something behind the viewer", () => {
    const ray = {
      origin: { x: 5, y: 1, z: 6 },
      direction: { x: 0, y: 0, z: -1 },
    };

    expect(pickTarget(ray, [villager])).toBeUndefined();
  });

  it("is the one nearest the viewer when two overlap, in any order", () => {
    const inFront: TapTarget = {
      id: "snail",
      kind: "critter",
      pos: new Vec(5, 8.25),
    };
    // It passes the critter at height 1.25 and the villager at height 1.
    const ray = sightThrough(5, 1, 8);

    expect(pickTarget(ray, [villager, inFront])).toBe(inFront);
    expect(pickTarget(ray, [inFront, villager])).toBe(inFront);
  });
});
