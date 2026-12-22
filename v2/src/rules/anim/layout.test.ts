import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { parseLayout } from "./layout";
import type { View } from "./layout";

/**
 * A part sheet as `make art` writes it, with two views. The tail comes before
 * the body on purpose: drawing order is file order, not alphabetical. The side
 * view comes first on purpose: a missing view shows down, not the first one.
 */
const exportedSheet = {
  pxPerWorldPixel: 8,
  views: {
    side: {
      parts: [
        {
          name: "head",
          image: "side_head.png",
          x: -8,
          y: -25,
          w: 16,
          h: 15,
          pivotX: 0,
          pivotY: -11.5,
        },
      ],
    },
    down: {
      parts: [
        {
          name: "tail",
          image: "down_tail.png",
          x: 2,
          y: -9,
          w: 5,
          h: 6,
          pivotX: 3,
          pivotY: -4,
        },
        {
          name: "body",
          image: "down_body.png",
          x: -6,
          y: -11.25,
          w: 12,
          h: 11.375,
          pivotX: 0,
          pivotY: -5.5625,
        },
      ],
    },
  },
};

const downView: View = {
  name: "down",
  parts: [
    {
      name: "tail",
      image: "down_tail.png",
      box: new Rect(new Vec(2, -9), new Vec(7, -3)),
      pivot: new Vec(3, -4),
    },
    {
      name: "body",
      image: "down_body.png",
      box: new Rect(new Vec(-6, -11.25), new Vec(6, 0.125)),
      pivot: new Vec(0, -5.5625),
    },
  ],
};

const sideView: View = {
  name: "side",
  parts: [
    {
      name: "head",
      image: "side_head.png",
      box: new Rect(new Vec(-8, -25), new Vec(8, -10)),
      pivot: new Vec(0, -11.5),
    },
  ],
};

describe("parseLayout", () => {
  it("reads how many drawing pixels make one world pixel", () => {
    expect(parseLayout(exportedSheet).pxPerWorldPixel).toBe(8);
  });

  it.each<{ view: string; want: View }>([
    { view: "down", want: downView },
    { view: "side", want: sideView },
  ])(
    "reads the $view view's parts in file order, with boxes and pivots from the feet",
    ({ view, want }) => {
      expect(parseLayout(exportedSheet).view(view)).toEqual(want);
    },
  );

  it("shows the down parts for a missing up view", () => {
    expect(parseLayout(exportedSheet).view("up")).toEqual(downView);
  });

  // The Go table's "broken JSON" row is not here: parseLayout takes what
  // JSON.parse returned, so malformed text never reaches it.
  it.each<{ name: string; json: unknown; want: string }>([
    {
      name: "no down view",
      json: { ...exportedSheet, views: { side: exportedSheet.views.side } },
      want: "part sheet has no down view",
    },
    {
      name: "two parts with the same name in one view",
      json: {
        ...exportedSheet,
        views: { down: { parts: [{ name: "ear" }, { name: "ear" }] } },
      },
      want: 'part sheet view "down" has two parts named "ear"',
    },
    {
      name: "a fraction of a drawing pixel per world pixel",
      json: { ...exportedSheet, pxPerWorldPixel: 7.5 },
      want: 'part sheet: field "pxPerWorldPixel" is 7.5, want a whole number',
    },
  ])("rejects a sheet with $name", ({ json, want }) => {
    expect(() => parseLayout(json)).toThrow(new Error(want));
  });
});
