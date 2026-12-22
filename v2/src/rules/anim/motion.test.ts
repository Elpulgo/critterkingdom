import { describe, expect, it } from "vitest";
import { parseCharacter } from "./character";
import type { Animation } from "./character";
import { parseLayout } from "./layout";
import { addAnimation, poseAnimation } from "./motion";
import type { PartPose } from "./pose";

/** A part sheet that has eyes in the down view only. */
const layout = parseLayout({
  pxPerWorldPixel: 8,
  views: {
    down: {
      parts: [
        { name: "body", x: -6, y: -10, w: 12, h: 10, pivotX: 0, pivotY: -5 },
        { name: "eyes", x: -3, y: -9, w: 6, h: 2, pivotX: 0, pivotY: -8 },
      ],
    },
    side: {
      parts: [
        { name: "body", x: -7, y: -10, w: 14, h: 10, pivotX: 0, pivotY: -5 },
      ],
    },
  },
});
const down = layout.view("down");

/** An animation of the given motions, written as in a rig file. */
function animation(...motions: object[]): Animation {
  return parseCharacter(layout, { animations: { idle: motions, walk: [] } })
    .idle;
}

interface Moves {
  lift: number;
  turn: number;
  scaleX: number;
  scaleY: number;
  flash: number;
}

const unmoved: Moves = { lift: 0, turn: 0, scaleX: 1, scaleY: 1, flash: 0 };

function expectMoves(pose: PartPose | undefined, want: Partial<Moves>) {
  const { lift, turn, scaleX, scaleY, flash } = { ...unmoved, ...want };
  expect(pose).toMatchObject({
    offset: { x: 0, y: expect.closeTo(-lift, 9) },
    turn: expect.closeTo(turn, 9),
    scaleX: expect.closeTo(scaleX, 9),
    scaleY: expect.closeTo(scaleY, 9),
    flash,
  });
}

/** 10 and 15 degrees in radians. */
const TURN_10 = 0.17453292519943295;
const TURN_15 = 0.2617993877991494;

const breathe = { motion: "breathe", size: 0.1, period: 2 };
const bob = { motion: "bob", size: 1, period: 0.3 };
const patter = { motion: "patter", size: 2, period: 1 };
const latePatter = { ...patter, phase: 0.5 };
const wiggle = { motion: "wiggle", size: 10, period: 1 };
const blink = { motion: "blink", period: 4, duration: 0.2 };
const lean = { motion: "lean", size: 15, period: 0.25 };
const squash = { motion: "squash", size: 0.2, period: 0.2 };
const flash = { motion: "flash", period: 0.2 };
const flatten = { motion: "flatten", size: 0.4 };

describe("poseAnimation", () => {
  it.each<{ name: string; motion: object; t: number; want: Partial<Moves> }>([
    {
      name: "breathe is tallest and thinnest at a quarter period",
      motion: breathe,
      t: 0.5,
      want: { scaleX: 0.9, scaleY: 1.1 },
    },
    {
      name: "breathe is shortest and widest at three quarters",
      motion: breathe,
      t: 1.5,
      want: { scaleX: 1.1, scaleY: 0.9 },
    },
    {
      name: "bob lifts by its size at half a period",
      motion: bob,
      t: 0.15,
      want: { lift: 1 },
    },
    {
      name: "bob lifts by half its size at a quarter period",
      motion: bob,
      t: 0.075,
      want: { lift: 0.5 },
    },
    {
      name: "bob is back on the ground at a whole period",
      motion: bob,
      t: 0.3,
      want: {},
    },
    {
      name: "patter lifts by its size at a quarter period",
      motion: patter,
      t: 0.25,
      want: { lift: 2 },
    },
    {
      name: "patter stays on the ground at three quarters",
      motion: patter,
      t: 0.75,
      want: {},
    },
    {
      name: "patter stays on the ground early in the second half",
      motion: patter,
      t: 0.6,
      want: {},
    },
    {
      name: "patter with phase 0.5 is on the ground at a quarter period",
      motion: latePatter,
      t: 0.25,
      want: {},
    },
    {
      name: "patter with phase 0.5 lifts by its size at three quarters",
      motion: latePatter,
      t: 0.75,
      want: { lift: 2 },
    },
    {
      name: "wiggle turns by its size in degrees at a quarter period",
      motion: wiggle,
      t: 0.25,
      want: { turn: TURN_10 },
    },
    {
      name: "wiggle turns the other way at three quarters",
      motion: wiggle,
      t: 0.75,
      want: { turn: -TURN_10 },
    },
    { name: "blink is open at the start", motion: blink, t: 0, want: {} },
    {
      name: "blink is open just before its last duration",
      motion: blink,
      t: 3.7,
      want: {},
    },
    {
      name: "blink is closed in its last duration",
      motion: blink,
      t: 3.85,
      want: { scaleY: 0.1 },
    },
    {
      name: "blink opens again when the next period starts",
      motion: blink,
      t: 4,
      want: {},
    },
    {
      name: "blink closes again at the end of the second period",
      motion: blink,
      t: 7.9,
      want: { scaleY: 0.1 },
    },
    { name: "lean has not turned at the start", motion: lean, t: 0, want: {} },
    {
      name: "lean turns by half its size at a sixth of its period",
      motion: { ...lean, period: 0.3 },
      t: 0.05,
      want: { turn: TURN_15 / 2 },
    },
    {
      name: "lean turns by its size at half its period",
      motion: lean,
      t: 0.125,
      want: { turn: TURN_15 },
    },
    {
      name: "lean has stopped at a whole period",
      motion: lean,
      t: 0.25,
      want: {},
    },
    {
      name: "lean does not start again after its period",
      motion: lean,
      t: 0.375,
      want: {},
    },
    {
      name: "squash has not squashed at the start",
      motion: squash,
      t: 0,
      want: {},
    },
    {
      name: "squash is shorter and wider by its size at half its period",
      motion: squash,
      t: 0.1,
      want: { scaleX: 1.2, scaleY: 0.8 },
    },
    {
      name: "squash is back to its drawn size at a whole period",
      motion: squash,
      t: 0.2,
      want: {},
    },
    {
      name: "squash does not start again after its period",
      motion: squash,
      t: 0.3,
      want: {},
    },
    {
      name: "flash is white at the start",
      motion: flash,
      t: 0,
      want: { flash: 1 },
    },
    {
      name: "flash is white late in the first half",
      motion: flash,
      t: 0.09,
      want: { flash: 1 },
    },
    {
      name: "flash is not white in the second half",
      motion: flash,
      t: 0.15,
      want: {},
    },
    {
      name: "flash is white again in the next period's first half",
      motion: flash,
      t: 0.25,
      want: { flash: 1 },
    },
    {
      name: "flash is not white in the next period's second half",
      motion: flash,
      t: 0.35,
      want: {},
    },
    {
      name: "flatten squashes to one minus its size at the start",
      motion: flatten,
      t: 0,
      want: { scaleY: 0.6 },
    },
    {
      name: "flatten squashes to one minus its size much later",
      motion: flatten,
      t: 7.3,
      want: { scaleY: 0.6 },
    },
  ])("$name", ({ motion, t, want }) => {
    expectMoves(poseAnimation(animation(motion), down, t)[0], want);
  });

  it("moves the whole character when a motion names no parts", () => {
    const [body, eyes] = poseAnimation(animation(bob), down, 0.15);
    expectMoves(body, { lift: 1 });
    expectMoves(eyes, { lift: 1 });
  });

  it("leaves the parts a motion does not name alone, also in a view without the named part", () => {
    const eyesBob = animation({ ...bob, parts: ["eyes"] });

    const [body, eyes] = poseAnimation(eyesBob, down, 0.15);
    expectMoves(body, {});
    expectMoves(eyes, { lift: 1 });

    const side = poseAnimation(eyesBob, layout.view("side"), 0.15);
    expect(side.map(({ name }) => name)).toEqual(["body"]);
    expectMoves(side[0], {});
  });
});

describe("addAnimation", () => {
  it("adds up lifts and multiplies scales on top of the poses it is given", () => {
    const idle = poseAnimation(animation(bob, flatten), down, 0.15);
    const [body] = addAnimation(idle, animation(bob, flatten), 0.15, 0.5);
    // Lifted by 1 and then half of 1; squashed to 0.6 and then to 0.8 of that.
    expectMoves(body, { lift: 1.5, scaleY: 0.48 });
  });

  it.each<{ weight: number; want: Partial<Moves> }>([
    { weight: 0.5, want: { scaleY: 0.1, flash: 1 } },
    { weight: 0.49, want: {} },
  ])(
    "plays blink and flash fully or not at all, at weight $weight",
    ({ weight, want }) => {
      // 0.05 s before the end of a blink's second and in the first half of a
      // flash's two seconds.
      const both = animation(
        { motion: "blink", period: 1, duration: 0.2 },
        { motion: "flash", period: 2 },
      );
      const rest = poseAnimation([], down, 0);
      expectMoves(addAnimation(rest, both, 0.95, weight)[0], want);
    },
  );
});
