import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { type Arrow, avoidRects, joinNear, placeArrow } from "./arrow";

const DOWN = Math.PI / 2;
const UP = -Math.PI / 2;

function expectArrow(got: Arrow, want: Arrow): void {
  expect(got.over).toBe(want.over);
  expect(got.pos.x).toBeCloseTo(want.pos.x, 9);
  expect(got.pos.y).toBeCloseTo(want.pos.y, 9);
  expect(got.angle).toBeCloseTo(want.angle, 9);
}

describe("placeArrow", () => {
  // The view is 800 by 600 with its corner at 100,50, so its centre is
  // 500,350; inset by the margin of 40 it runs from 140,90 to 860,610.
  const view = new Rect(new Vec(100, 50), new Vec(900, 650));
  const margin = 40;

  it.each([
    {
      name: "in view",
      target: new Vec(600, 450),
      pos: new Vec(600, 410),
    },
    {
      name: "near the left edge, moved right into the inset view",
      target: new Vec(110, 300),
      pos: new Vec(140, 260),
    },
    {
      name: "just far enough below the top for the arrow to fit",
      target: new Vec(500, 130),
      pos: new Vec(500, 90),
    },
  ])("hovers above a target $name, pointing down", ({ target, pos }) => {
    expectArrow(placeArrow(view, target, margin), {
      pos,
      angle: DOWN,
      over: true,
    });
  });

  it.each([
    {
      name: "to the left",
      target: new Vec(-100, 350),
      pos: new Vec(140, 350),
      angle: Math.PI,
    },
    {
      name: "to the right",
      target: new Vec(1200, 350),
      pos: new Vec(860, 350),
      angle: 0,
    },
    {
      name: "above",
      target: new Vec(500, -20),
      pos: new Vec(500, 90),
      angle: UP,
    },
    {
      name: "below",
      target: new Vec(500, 900),
      pos: new Vec(500, 610),
      angle: DOWN,
    },
    {
      // 800,800 from the centre: the bottom edge, 260 down, comes first.
      name: "diagonally below right",
      target: new Vec(1300, 1150),
      pos: new Vec(760, 610),
      angle: Math.PI / 4,
    },
    {
      // -900,-300 from the centre: the left edge, 360 across, comes first,
      // at 0.4 of the way.
      name: "diagonally above left",
      target: new Vec(-400, 50),
      pos: new Vec(140, 230),
      angle: -Math.PI + Math.atan(1 / 3),
    },
    {
      // Hovering would put the arrow at y 30, above the inset top.
      name: "in view but too near the top to hover above",
      target: new Vec(500, 60),
      pos: new Vec(500, 90),
      angle: UP,
    },
    {
      // -400,-300 from the centre: the top edge, 260 up, comes first, at
      // 13/15 of the way.
      name: "in the top left corner of the view",
      target: new Vec(100, 50),
      pos: new Vec(500 - (400 * 13) / 15, 90),
      angle: -Math.PI + Math.atan(3 / 4),
    },
  ])(
    "sits on the inset edge and points at a target $name",
    ({ target, pos, angle }) => {
      expectArrow(placeArrow(view, target, margin), {
        pos,
        angle,
        over: false,
      });
    },
  );
});

describe("avoidRects", () => {
  // The smallest screen, with v1's HUD on it: three tracker rows down the top
  // left corner, the first one wider for its counter, and the backpack button
  // in the top right corner. The inset view runs from 48,48 to 520,272.
  const view = new Rect(new Vec(0, 0), new Vec(568, 320));
  const margin = 48;
  const radius = 30;
  const hud = [
    new Rect(new Vec(12, 12), new Vec(122, 68)),
    new Rect(new Vec(12, 76), new Vec(68, 132)),
    new Rect(new Vec(12, 140), new Vec(68, 196)),
    new Rect(new Vec(492, 12), new Vec(556, 76)),
  ];

  // From the first row the arrow moves down to y 98, which is inside the
  // second row's reach, and from there right to x 98. From the backpack button
  // it moves left to x 462.
  it.each([
    {
      name: "off the screen, up and left",
      target: new Vec(-188, -64),
      pos: new Vec(98, 98),
      toTarget: new Vec(-286, -162),
    },
    {
      name: "off the screen, up and right",
      target: new Vec(900, -150),
      pos: new Vec(462, 48),
      toTarget: new Vec(438, -198),
    },
    {
      name: "in view near the top left corner",
      target: new Vec(30, 30),
      pos: new Vec(98, 98),
      toTarget: new Vec(-68, -68),
    },
    {
      name: "in view near the top right corner",
      target: new Vec(550, 30),
      pos: new Vec(462, 48),
      toTarget: new Vec(88, -18),
    },
    {
      // It hovered at 48,102, on the second row.
      name: "in view under the tracker",
      target: new Vec(30, 150),
      pos: new Vec(98, 102),
      toTarget: new Vec(-68, 48),
    },
  ])(
    "moves out from under the HUD the shortest way and points at a target $name",
    ({ target, pos, toTarget }) => {
      const placed = placeArrow(view, target, margin);

      expectArrow(avoidRects(placed, view, target, margin, radius, hud), {
        pos,
        angle: Math.atan2(toTarget.y, toTarget.x),
        over: false,
      });
    },
  );

  it.each([
    { name: "clear of the HUD", keepOut: hud },
    { name: "with no way out inside the inset view", keepOut: [view] },
  ])("leaves an arrow $name hovering where it is", ({ keepOut }) => {
    const target = new Vec(300, 200);
    const placed = placeArrow(view, target, margin);

    expectArrow(avoidRects(placed, view, target, margin, radius, keepOut), {
      pos: new Vec(300, 152),
      angle: DOWN,
      over: true,
    });
  });
});

it("joinNear joins what an arrow cannot pass between, also through a third part", () => {
  const left = new Rect(new Vec(0, 0), new Vec(100, 50));
  const right = new Rect(new Vec(200, 0), new Vec(300, 50));
  // 50 from either, and an arrow that reaches 30 needs 60.
  const middle = new Rect(new Vec(110, 100), new Vec(190, 120));
  // Just far enough below the middle one.
  const below = new Rect(new Vec(110, 180), new Vec(190, 200));

  expect(joinNear([left, right, below, middle], 30)).toEqual([
    below,
    new Rect(new Vec(0, 0), new Vec(300, 120)),
  ]);
});
