import { describe, expect, it } from "vitest";
import { Animator } from "./animator";
import type { ActionName } from "./animator";
import { parseCharacter } from "./character";
import { parseLayout } from "./layout";
import type { PartPose } from "./pose";

const body = { name: "body", x: -6, y: -10, w: 12, h: 10, pivotY: -5 };

/**
 * An animator for a small critter. Idle breathes the body (tallest at 0.25 s)
 * and blinks the eyes, closed for the last 0.75 s of each second. Walk bobs
 * everything by 1, patters the foot by 2 and wiggles the tail by 10 degrees,
 * all at their top at 0.25 s. The frame times below are mostly sums of powers
 * of two, so that they add up exactly.
 */
function walkingCritter(): Animator {
  const layout = parseLayout({
    pxPerWorldPixel: 8,
    views: {
      down: {
        parts: [
          body,
          { name: "eyes", x: -3, y: -9, w: 6, h: 2, pivotY: -8 },
          { name: "foot", x: -2, y: -2, w: 4, h: 2, pivotY: -1 },
          { name: "tail", x: 4, y: -6, w: 4, h: 3, pivotX: 4, pivotY: -4 },
        ],
      },
    },
  });
  return new Animator(
    parseCharacter(layout, {
      animations: {
        idle: [
          { motion: "breathe", parts: ["body"], size: 0.1, period: 1 },
          { motion: "blink", parts: ["eyes"], period: 1, duration: 0.75 },
        ],
        walk: [
          { motion: "bob", size: 1, period: 0.5 },
          { motion: "patter", parts: ["foot"], size: 2, period: 1 },
          { motion: "wiggle", parts: ["tail"], size: 10, period: 1 },
        ],
      },
    }),
  );
}

/**
 * An animator for a critter of one part, 0.125 s into its idle breathing. Its
 * swing leans the body by up to 12 degrees over 0.25 s; it has no hurt or nap.
 */
function swingingCritter(): Animator {
  const layout = parseLayout({
    pxPerWorldPixel: 8,
    views: { down: { parts: [body] } },
  });
  const animator = new Animator(
    parseCharacter(layout, {
      animations: {
        idle: [{ motion: "breathe", parts: ["body"], size: 0.1, period: 1 }],
        walk: [{ motion: "bob", size: 1, period: 0.5 }],
        swing: [{ motion: "lean", parts: ["body"], size: 12, period: 0.25 }],
      },
    }),
  );
  animator.update(0.125, false);
  return animator;
}

function updateTimes(
  animator: Animator,
  times: number,
  dt: number,
  walking: boolean,
) {
  for (let i = 0; i < times; i++) {
    animator.update(dt, walking);
  }
}

function part(animator: Animator, name: string): PartPose | undefined {
  return animator.pose("down").find((pose) => pose.name === name);
}

const near = (value: number): number => expect.closeTo(value, 9) as number;

/** What the motions of a walk change, for a part that does not walk. */
const STANDING = { offset: { x: 0, y: 0 }, turn: 0 };

/** Breathing at 0.125 s: 0.1 * sin(45 degrees) taller and as much thinner. */
const BREATHING_AT_AN_EIGHTH = {
  ...STANDING,
  scaleX: near(0.9292893218813452),
  scaleY: near(1.0707106781186548),
  flash: 0,
};

describe("Animator", () => {
  it("shows only idle motion for a critter that has never walked", () => {
    const animator = walkingCritter();
    const standing = Array.from({ length: 4 }, () => STANDING);

    // Idle plays at full strength from the first frame on.
    animator.update(0.0625, false);
    expect(part(animator, "body")?.scaleY).toBeCloseTo(1.038268343236509, 9);
    expect(animator.pose("down")).toMatchObject(standing);

    for (let frame = 2; frame <= 4; frame++) {
      animator.update(0.0625, false);
      expect(animator.pose("down")).toMatchObject(standing);
    }
    expect(part(animator, "body")).toMatchObject({
      scaleX: near(0.9),
      scaleY: near(1.1),
    });
    expect(part(animator, "eyes")).toMatchObject({ scaleY: near(0.1) });
  });

  it("shows the walk alone after walking longer than the blend time", () => {
    const animator = walkingCritter();
    updateTimes(animator, 4, 0.0625, true);

    // Idle is 0.25 s in as well, where its breathing and blink would show.
    const unscaled = { scaleX: 1, scaleY: 1 };
    expect(animator.pose("down")).toMatchObject([
      { name: "body", offset: { x: 0, y: near(-1) }, turn: 0, ...unscaled },
      { name: "eyes", offset: { x: 0, y: near(-1) }, turn: 0, ...unscaled },
      // The bob's 1 and the patter's 2.
      { name: "foot", offset: { x: 0, y: near(-3) }, turn: 0, ...unscaled },
      {
        name: "tail",
        offset: { x: 0, y: near(-1) },
        turn: near(0.17453292519943295),
        ...unscaled,
      },
    ]);
  });

  it("shrinks the walk's lift to zero within the blend time after stopping", () => {
    const animator = walkingCritter();
    updateTimes(animator, 4, 0.0625, true);

    animator.update(1 / 60, false);
    expect(part(animator, "body")?.offset.y).toBeCloseTo(-5 / 6, 9);

    // Six frames of 1/60 s in all: the whole blend time.
    updateTimes(animator, 5, 1 / 60, false);
    const standing = Array.from({ length: 4 }, () => STANDING);
    for (let frame = 0; frame < 60; frame++) {
      expect(animator.pose("down")).toMatchObject(standing);
      animator.update(1 / 60, false);
    }
  });

  it("gives the same pose for the same frame times", () => {
    const first = walkingCritter();
    const second = walkingCritter();
    const frames: [dt: number, walking: boolean][] = [
      [0.016, false],
      [0.033, true],
      [0.017, true],
      [0.05, true],
      [0.02, false],
      [0.031, false],
      [0.016, true],
      [0.4, false],
    ];
    for (const [dt, walking] of frames) {
      first.update(dt, walking);
      second.update(dt, walking);
      expect(first.pose("down")).toEqual(second.pose("down"));
    }
  });

  it("leans a swing on top of idle until the action is cleared", () => {
    const animator = swingingCritter();

    // Half way through the swing the lean is at its full 12 degrees.
    animator.setAction("swing", 0.125);
    expect(part(animator, "body")).toMatchObject({
      ...BREATHING_AT_AN_EIGHTH,
      turn: near(0.20943951023931953),
    });

    // The same time again: only the missing action may end the lean.
    animator.setAction(undefined, 0.125);
    expect(part(animator, "body")).toMatchObject(BREATHING_AT_AN_EIGHTH);
  });

  it.each<ActionName>(["hurt", "nap"])(
    "leaves the idle pose alone for a critter without a %s animation",
    (action) => {
      const animator = swingingCritter();
      animator.setAction(action, 0.125);
      expect(part(animator, "body")).toMatchObject(BREATHING_AT_AN_EIGHTH);
    },
  );
});
