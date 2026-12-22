import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { applyPose, restPose } from "./pose";
import type { PartPose } from "./pose";

const body = restPose({
  name: "body",
  image: "down_body.png",
  box: new Rect(new Vec(-6, -10), new Vec(6, 0)),
  pivot: new Vec(0, -5),
});

describe("applyPose", () => {
  // Two world pixels right of the pivot.
  const besidePivot = new Vec(2, -5);

  it.each<{
    name: string;
    moves: Partial<PartPose>;
    point?: Vec;
    want: Vec;
  }>([
    {
      name: "leaves a point of a part at rest where it is",
      moves: {},
      want: new Vec(2, -5),
    },
    {
      name: "swings the point below the pivot on a quarter turn",
      moves: { turn: Math.PI / 2 },
      want: new Vec(0, -3),
    },
    {
      name: "moves the turned point by the offset",
      moves: { offset: new Vec(1, -1), turn: Math.PI / 2 },
      want: new Vec(1, -4),
    },
    {
      name: "squashes before it turns",
      moves: { turn: Math.PI / 2, scaleX: 2, scaleY: 0.5 },
      want: new Vec(0, -1),
    },
    {
      name: "squashes a point above the pivot down toward it",
      moves: { scaleX: 2, scaleY: 0.5 },
      point: new Vec(2, -10),
      want: new Vec(4, -7.5),
    },
    {
      name: "mirrors about the feet after everything else",
      moves: { offset: new Vec(1, -1), turn: Math.PI / 2, mirrored: true },
      want: new Vec(-1, -4),
    },
    {
      name: "mirrors a part at rest to the other side of the feet",
      moves: { mirrored: true },
      want: new Vec(-2, -5),
    },
  ])("$name", ({ moves, point = besidePivot, want }) => {
    const got = applyPose({ ...body, ...moves }, point);
    expect(got.x).toBeCloseTo(want.x, 9);
    expect(got.y).toBeCloseTo(want.y, 9);
  });
});
