import { describe, expect, it } from "vitest";
import type { WorldPoint } from "../rules/world/space";
import { createFollowCamera } from "./followCamera";
import { screenPoint } from "./screenPoint";

describe("where a point of the world shows on the canvas", () => {
  /** For a camera that follows (25, 12), on a 1024 by 768 canvas. */
  function shownAt(point: WorldPoint) {
    const follow = createFollowCamera({ cols: 40, rows: 30 });
    follow.resize(1024, 768);
    follow.setTarget({ x: 25, z: 12 });
    follow.snap();
    follow.apply(0);
    return screenPoint(follow.camera, point, 1024, 768);
  }

  it("is the middle for the point that the camera looks at", () => {
    const shown = shownAt({ x: 25, y: 0, z: 12 });

    expect(shown?.x).toBeCloseTo(512, 9);
    expect(shown?.y).toBeCloseTo(384, 9);
  });

  it("is the bottom right corner for the ground that shows there", () => {
    // Worked out in pointerRay.test.ts.
    const shown = shownAt({ x: 29.46106, y: 0, z: 16.36764 });

    expect(shown?.x).toBeCloseTo(1024, 2);
    expect(shown?.y).toBeCloseTo(768, 2);
  });

  it("is nowhere for a point behind the camera", () => {
    // The camera is 9.19 up and 7.71 behind (25, 12), and looks 50° down.
    expect(shownAt({ x: 25, y: 12, z: 24 })).toBeUndefined();
  });
});
