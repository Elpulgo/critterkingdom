import type { Vec } from "../geom/geom";
import { dir, type Facing } from "./facing";

/**
 * How close, feet to feet in world units, something must be for the critter to
 * interact with it.
 */
export const INTERACT_REACH = 1.5;

/**
 * How close, in world units, the critter's feet must come to an item lying on
 * the map to pick it up by walking over it.
 */
export const PICKUP_REACH = 0.5;

/**
 * The smallest share of a candidate's distance that must lie along the
 * critter's facing: 0.5 is cos 60°, so the cone in front of the critter is 120
 * degrees wide.
 */
const INTERACT_CONE = 0.5;

/**
 * The index of the candidate that the critter, with its feet at pos, would
 * interact with: the nearest one within INTERACT_REACH that lies inside the 120
 * degree cone in front of it. A candidate behind the critter, straight beside
 * it or on its feet is never picked. On equal distances the lower index wins.
 * Returns undefined when no candidate qualifies.
 */
export function pickInteractable(
  pos: Vec,
  facing: Facing,
  candidates: readonly Vec[],
): number | undefined {
  const ahead = dir(facing);
  let picked: number | undefined;
  let nearest = Infinity;
  candidates.forEach((candidate, i) => {
    const off = candidate.sub(pos);
    const distance = off.len();
    const along = off.x * ahead.x + off.y * ahead.y;
    const inFront = along > 0 && along >= INTERACT_CONE * distance;
    if (distance <= INTERACT_REACH && inFront && distance < nearest) {
      picked = i;
      nearest = distance;
    }
  });
  return picked;
}
