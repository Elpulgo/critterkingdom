import type { Vec } from "../geom/geom";

/** How far a hit pushes its target back, in world units. */
export const KNOCKBACK_DISTANCE = 0.75;

/**
 * The push that a hit gives its target: KNOCKBACK_DISTANCE straight away from
 * the attacker, or the zero vector when the two stand on the same point.
 */
export function knockback(attacker: Vec, target: Vec): Vec {
  return target.sub(attacker).normalized().scale(KNOCKBACK_DISTANCE);
}
