import { expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { snapDirection } from "./direction";

/** Each part of a diagonal direction of length 1. */
const D = 0.70710678;

it.each([
  ["a stick at rest does not walk", 0, 0, 0, 0],
  ["a light push does not walk", 0.1, 0.1, 0, 0],
  ["a push just short of the dead zone's edge does not walk", 0, 0.249, 0, 0],
  ["both parts count together towards the dead zone", 0.2, 0.2, D, D],
  ["a push to the dead zone's edge walks at full speed", 0, -0.25, 0, -1],
  ["mostly right walks right", 0.9, 0.3, 1, 0],
  ["nearer the diagonal than right walks diagonally", 0.7, 0.5, D, D],
  ["straight down walks down", 0, 1, 0, 1],
  ["down and left walks diagonally", -0.5, 0.45, -D, D],
  ["mostly left walks left, from below", -0.9, 0.1, -1, 0],
  ["mostly left walks left, from above too", -0.9, -0.1, -1, 0],
  ["up and left walks diagonally", -0.6, -0.6, -D, -D],
  ["mostly up walks up", -0.2, -0.9, 0, -1],
  ["up and right walks diagonally", 0.6, -0.6, D, -D],
  // The border between right and a diagonal is at 22.5 degrees, where y is
  // 0.4142 times x.
  ["just below the border to the diagonal walks right", 1, 0.41, 1, 0],
  ["just past the border to the diagonal walks diagonally", 1, 0.42, D, D],
  ["just below the border walks right when pushed up too", 1, -0.41, 1, 0],
  ["just past the border walks diagonally when pushed up", 1, -0.42, D, -D],
])("snaps a stick to eight directions: %s", (_rule, x, y, wantX, wantY) => {
  const got = snapDirection(new Vec(x, y));

  expect(got.x).toBeCloseTo(wantX, 6);
  expect(got.y).toBeCloseTo(wantY, 6);
});
