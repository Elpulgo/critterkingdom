import type { Vec } from "../geom/geom";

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
