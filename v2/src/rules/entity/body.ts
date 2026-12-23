import { Rect, Vec } from "../geom/geom";
import type { GameMap } from "../world/tilemap";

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

/**
 * How high the ground is under feet at pos. Feet on the line between two rows
 * stand on the upper one, because the feet box lies above them: a critter that
 * walks down against a ledge is not on top of it yet.
 */
export function heightUnder(map: Pick<GameMap, "heightAt">, pos: Vec): number {
  return map.heightAt(Math.floor(pos.x), Math.ceil(pos.y) - 1);
}
