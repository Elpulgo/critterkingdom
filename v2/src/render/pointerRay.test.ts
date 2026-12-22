import { describe, expect, it } from "vitest";
import { groundPoint } from "../rules/world/tapPick";
import { createFollowCamera } from "./followCamera";
import { pointerRay } from "./pointerRay";

describe("the ground under a point of the canvas", () => {
  /** What a camera that follows (25, 12) shows there on a 1024 by 768 canvas. */
  function groundAt(x: number, y: number) {
    const follow = createFollowCamera({ cols: 40, rows: 30 });
    follow.resize(1024, 768);
    follow.setTarget({ x: 25, z: 12 });
    follow.snap();
    follow.apply(0);
    return groundPoint(pointerRay(follow.camera, x, y, 1024, 768));
  }

  it("is the camera's target in the middle", () => {
    const ground = groundAt(512, 384);

    expect(ground?.x).toBeCloseTo(25, 10);
    expect(ground?.y).toBeCloseTo(12, 10);
  });

  it("is nearer the viewer lower on the canvas, and further right to the right", () => {
    // The camera is 9.19253 up and 7.71345 behind its target. The bottom of the
    // picture looks 70° down, so it meets the ground 3.34581 in front of the
    // camera, and there the picture reaches 4.46106 to each side.
    const ground = groundAt(1024, 768);

    expect(ground?.x).toBeCloseTo(29.46106, 4);
    expect(ground?.y).toBeCloseTo(16.36764, 4);
  });
});
