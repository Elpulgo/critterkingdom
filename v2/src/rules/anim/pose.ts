import { Vec } from "../geom/geom";
import type { Part } from "./layout";

/**
 * How many world pixels, the unit of a part sheet's boxes and of the motions,
 * make one unit of the 3D world: a tile is one unit.
 */
export const WORLD_PIXELS_PER_UNIT = 16;

/**
 * Where one part sits at one moment: the part at rest and how the motions move
 * it.
 */
export interface PartPose extends Part {
  /** Moves the part, in world pixels; a negative y lifts it. */
  readonly offset: Vec;
  /**
   * Turns the part about its pivot, in radians. Y grows downwards, so a
   * positive turn is clockwise on screen.
   */
  readonly turn: number;
  /** Squash the part about its pivot; 1 is its drawn size. */
  readonly scaleX: number;
  readonly scaleY: number;
  /**
   * How far the part's colours are blended toward white, from 0 (its own
   * colours) to 1 (all white), for the hurt blink.
   */
  readonly flash: number;
  /**
   * Flips the posed part about the feet, for the side view drawn facing the
   * other way.
   */
  readonly mirrored: boolean;
}

/** The part where it is drawn, unmoved. */
export function restPose(part: Part): PartPose {
  return {
    ...part,
    offset: new Vec(0, 0),
    turn: 0,
    scaleX: 1,
    scaleY: 1,
    flash: 0,
    mirrored: false,
  };
}

/**
 * Maps a point of the part at rest, in world pixels from the feet, to its posed
 * place: squashed and then turned about the pivot, moved by the offset, and
 * finally mirrored about the feet.
 */
export function applyPose(pose: PartPose, point: Vec): Vec {
  const fromPivot = point.sub(pose.pivot);
  const x = fromPivot.x * pose.scaleX;
  const y = fromPivot.y * pose.scaleY;
  const sin = Math.sin(pose.turn);
  const cos = Math.cos(pose.turn);
  const posed = pose.pivot
    .add(new Vec(x * cos - y * sin, x * sin + y * cos))
    .add(pose.offset);
  return pose.mirrored ? new Vec(-posed.x, posed.y) : posed;
}
