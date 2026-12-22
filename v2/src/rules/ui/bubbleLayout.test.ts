import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { bubbleBox } from "./bubbleLayout";

describe("the speech bubble", () => {
  /** Its left, top, width and height over a head in an overlay. */
  function placeOver(head: Vec, width: number, height: number) {
    const { min, max } = bubbleBox(head, { width, height });
    return [min.x, min.y, max.x - min.x, max.y - min.y];
  }

  // Free of the edges it starts 14.4 left of the head and 43.2 above it.
  it.each([
    ["in the middle", new Vec(250, 160), [235.6, 116.8]],
    ["at the left edge", new Vec(10, 160), [8, 116.8]],
    ["at the top edge", new Vec(250, 20), [235.6, 8]],
    ["at the right edge", new Vec(560, 160), [512, 116.8]],
    ["at the bottom edge", new Vec(250, 318), [235.6, 264]],
    ["beyond the top left corner", new Vec(-30, -90), [8, 8]],
    ["beyond the bottom right corner", new Vec(700, 400), [512, 264]],
  ])(
    "sits above a head %s, 8 pixels inside the screen",
    (_where, head, [left, top]) => {
      expect(placeOver(head, 568, 320)).toEqual(
        [left, top, 48, 48].map((value) => expect.closeTo(value, 9)),
      );
    },
  );

  it("shrinks to fit a screen that has no room for all of it", () => {
    // 40 pixels less 8 on each side leave 24.
    expect(placeOver(new Vec(20, 160), 40, 320)).toEqual(
      [8, 138.4, 24, 24].map((value) => expect.closeTo(value, 9)),
    );
  });
});
