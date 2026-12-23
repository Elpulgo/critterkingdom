import { Vec } from "../geom/geom";

/** How far ahead the aim-assist cone reaches, in world units. */
export const AIM_RANGE = 2.5;

/** Half the width of the aim-assist cone, in radians: 45 degrees. */
const AIM_HALF_ANGLE = Math.PI / 4;

/** Absorbs rounding, so that an enemy exactly on the cone's edge is inside. */
const CONE_SLACK = 1e-9;

/**
 * The unit vector towards the nearest enemy in the aim-assist cone in front of
 * origin along facing, or facing at length 1 when no enemy is in it. A zero
 * facing has no cone and gives the zero vector.
 */
export function aim(origin: Vec, facing: Vec, enemies: readonly Vec[]): Vec {
  let best = facing.normalized();
  let nearest = Infinity;
  for (const enemy of enemies) {
    const way = enemy.sub(origin);
    if (way.len() < nearest && inAimCone(origin, facing, enemy)) {
      nearest = way.len();
      best = way.normalized();
    }
  }
  return best;
}

/**
 * Whether p lies in the aim-assist cone in front of origin along facing: at most
 * AIM_RANGE away and at most 45 degrees off facing. Origin itself is outside the
 * cone, and a zero facing has no cone.
 */
export function inAimCone(origin: Vec, facing: Vec, p: Vec): boolean {
  const way = p.sub(origin);
  // A zero vector stays zero when normalized, so its cosine of 0 is outside.
  const ahead = facing.normalized();
  const to = way.normalized();
  const cosine = to.x * ahead.x + to.y * ahead.y;
  return (
    way.len() <= AIM_RANGE && cosine >= Math.cos(AIM_HALF_ANGLE) - CONE_SLACK
  );
}
