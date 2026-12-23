import type { Vec } from "../geom/geom";
import type { GameMap } from "./tilemap";

/** A point in the 3D world, in world units. */
export interface WorldPoint {
  /** Grows to the right on the map. */
  readonly x: number;
  /** Grows upwards; the ground plane is at 0. */
  readonly y: number;
  /** Grows down the map, towards the viewer. */
  readonly z: number;
}

/**
 * The point in the 3D world of a point p on the floor plan, height world units
 * above the ground plane. This is the only place that knows how the axes of a
 * map lie in the 3D world.
 */
export function toWorld(p: Vec, height = 0): WorldPoint {
  return { x: p.x, y: height, z: p.y };
}

/**
 * The point in the 3D world of feet at pos, on top of the ground there. Feet on
 * the line between two rows stand on the upper one, because the feet box lies
 * above them: a critter that walks down against a ledge is not on top of it yet.
 */
export function onGround(map: Pick<GameMap, "heightAt">, pos: Vec): WorldPoint {
  return toWorld(pos, map.heightAt(Math.floor(pos.x), Math.ceil(pos.y) - 1));
}
