import { Vec } from "../geom/geom";

/**
 * How far a stick must be pushed, from 0 to 1, before the critter walks, so that
 * a stick that does not rest exactly in its middle does not make it creep.
 */
export const STICK_DEAD_ZONE = 0.25;

/** The eight walk directions, clockwise on screen from the right. */
const EIGHT_WAY = [
  new Vec(1, 0),
  new Vec(1, 1).normalized(),
  new Vec(0, 1),
  new Vec(-1, 1).normalized(),
  new Vec(-1, 0),
  new Vec(-1, -1).normalized(),
  new Vec(0, -1),
  new Vec(1, -1).normalized(),
];

/**
 * The walk direction of four direction buttons, true while held: zero, or one of
 * eight directions of length 1. Opposite buttons cancel each other out.
 */
export function keyDirection(
  up: boolean,
  down: boolean,
  left: boolean,
  right: boolean,
): Vec {
  return new Vec(
    Number(right) - Number(left),
    Number(down) - Number(up),
  ).normalized();
}

/**
 * The walk direction nearest to a stick position with each part from -1 to 1,
 * or zero inside the dead zone.
 */
export function snapDirection(stick: Vec): Vec {
  if (stick.len() < STICK_DEAD_ZONE) {
    return new Vec(0, 0);
  }
  const eighths = Math.round(Math.atan2(stick.y, stick.x) / (Math.PI / 4));
  // The angle runs from -4 to 4 eighths of a turn; & 7 wraps it to 0 to 7.
  return EIGHT_WAY[eighths & 7];
}
