const FULL_TURN = 2 * Math.PI;

/** A quarter turn per second, in radians per second. */
const SPIN_SPEED = Math.PI / 2;

/**
 * Returns the angle, in radians, after spinning for dtSeconds. The result is
 * always in [0, 2π), also when the input angle or the time step is negative.
 */
export function advanceSpin(angle: number, dtSeconds: number): number {
  const turned = (angle + SPIN_SPEED * dtSeconds) % FULL_TURN;
  // % keeps the sign of its left side, so a negative angle needs one more turn.
  return (turned + FULL_TURN) % FULL_TURN;
}
