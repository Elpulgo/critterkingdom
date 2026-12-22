import { Rect, Vec } from "../geom/geom";

/** Half the width of a character's feet box, in world units. */
const BOX_HALF_WIDTH = 0.375;
/** The height of a character's feet box, in world units. */
const BOX_HEIGHT = 0.625;

/** Solid scenery that stops a character and slides it along walls. */
export interface Walls {
  /** The part of delta that box can move. */
  slide(box: Rect, delta: Vec): Vec;
}

/**
 * The box that a character collides with, in world units, for feet that touch
 * the ground at pos: the middle of the bottom edge.
 */
export function feetBox(pos: Vec): Rect {
  return new Rect(
    new Vec(pos.x - BOX_HALF_WIDTH, pos.y - BOX_HEIGHT),
    new Vec(pos.x + BOX_HALF_WIDTH, pos.y),
  );
}
