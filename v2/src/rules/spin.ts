const FULL_TURN = 2 * Math.PI;

/** A quarter turn per second, in radians per second. */
const SPIN_SPEED = Math.PI / 2;

/**
 * Returns the angle, in radians, after spinning for dtSeconds. The result is
 * always in [0, 2π), also when the input angle or the time step is negative.
 */
export function advanceSpin(angle: number, dtSeconds: number): number {
  return wrapAngle(angle + SPIN_SPEED * dtSeconds);
}

/**
 * Returns the angle, in radians, that lies alpha of the way from one angle to
 * another along the shortest arc. The result is always in [0, 2π).
 */
export function lerpAngle(from: number, to: number, alpha: number): number {
  const forward = wrapAngle(to - from);
  const shortest = forward > Math.PI ? forward - FULL_TURN : forward;
  return wrapAngle(from + shortest * alpha);
}

/** Returns the same direction as an angle in [0, 2π). */
function wrapAngle(angle: number): number {
  // % keeps the sign of its left side, so a negative angle needs one more turn.
  return ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
}
