import { Vec } from "../geom/geom";
import type { Animation, Motion } from "./character";
import type { View } from "./layout";
import { restPose } from "./pose";
import type { PartPose } from "./pose";

/** How far a blink squashes its parts. */
export const BLINK_CLOSED_SCALE_Y = 0.1;

/**
 * The least weight at which a blink still closes its parts and a flash still
 * whitens them: neither can be half done, so they play while their animation is
 * the larger share of the pose.
 */
const ALL_OR_NOTHING_MIN_WEIGHT = 0.5;

/**
 * Where every part of the view sits at time t, in seconds into the animation,
 * in the view's drawing order. The same t always gives the same pose.
 */
export function poseAnimation(
  animation: Animation,
  view: View,
  t: number,
): PartPose[] {
  return addAnimation(view.parts.map(restPose), animation, t, 1);
}

/**
 * The poses with the animation at time t added on top, its amount scaled by
 * weight: 1 is full strength and 0 changes nothing. Each motion moves the parts
 * it names, or every part when it names none. Offsets and turns add up and
 * scales multiply, so several motions can move one part. The given poses are
 * left as they are.
 */
export function addAnimation(
  poses: readonly PartPose[],
  animation: Animation,
  t: number,
  weight: number,
): PartPose[] {
  return poses.map((pose) =>
    animation
      .filter(({ parts }) => parts.length === 0 || parts.includes(pose.name))
      .reduce((moved, motion) => addMotion(moved, motion, t, weight), pose),
  );
}

function addMotion(
  pose: PartPose,
  { kind, size, period, phase, duration }: Motion,
  t: number,
  weight: number,
): PartPose {
  // Flatten holds still and may have no period to divide by.
  if (kind === "flatten") {
    return scaled(pose, 1, 1 - weight * size);
  }

  const amount = weight * size;
  const cycles = t / period + phase;
  /** How far into the current cycle, from 0 up to 1. */
  const intoCycle = cycles - Math.floor(cycles);
  const wave = Math.sin(2 * Math.PI * cycles);
  switch (kind) {
    case "breathe":
      return scaled(pose, 1 - amount * wave, 1 + amount * wave);
    case "blink": {
      const closed =
        weight >= ALL_OR_NOTHING_MIN_WEIGHT &&
        intoCycle * period >= period - duration;
      return closed ? scaled(pose, 1, BLINK_CLOSED_SCALE_Y) : pose;
    }
    case "bob":
      return lifted(pose, amount * Math.sin(Math.PI * cycles) ** 2);
    case "patter":
      return lifted(pose, amount * Math.max(0, wave));
    case "wiggle":
      return turned(pose, amount * wave);
    case "lean":
      return turned(pose, amount * once(cycles));
    case "squash": {
      const squash = amount * once(cycles);
      return scaled(pose, 1 + squash, 1 - squash);
    }
    case "flash": {
      const white = weight >= ALL_OR_NOTHING_MIN_WEIGHT && intoCycle < 0.5;
      return white ? { ...pose, flash: 1 } : pose;
    }
  }
}

function scaled(pose: PartPose, x: number, y: number): PartPose {
  return { ...pose, scaleX: pose.scaleX * x, scaleY: pose.scaleY * y };
}

/** Lifts the part by some world pixels; up is negative y. */
function lifted(pose: PartPose, height: number): PartPose {
  return { ...pose, offset: pose.offset.sub(new Vec(0, height)) };
}

function turned(pose: PartPose, degrees: number): PartPose {
  return { ...pose, turn: pose.turn + (degrees * Math.PI) / 180 };
}

/**
 * A single smooth rise and fall over the first cycle, for one-shot motions: 0
 * at the start, 1 at half a cycle and 0 again from a whole cycle on.
 */
function once(cycles: number): number {
  return cycles <= 0 || cycles >= 1 ? 0 : Math.sin(Math.PI * cycles);
}
