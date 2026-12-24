import { Rect, Vec } from "../geom/geom";
import { reached } from "./health";

/**
 * One projectile of a boss. It flies in a straight line: a spit toward where the
 * critter was at its launch, a shed pinecone away from the roll before it.
 */
export interface SpitProjectile {
  /** The clock time at which it left the boss. */
  readonly launch: number;
  /** The middle of the boss's sprite box at the launch. */
  readonly from: Vec;
  /** The unit direction in which it flies. */
  readonly dir: Vec;
}

/** What the projectiles of one kind of boss have in common. */
export interface SpitKind {
  /** How fast they fly, in world units per second. */
  readonly speed: number;
  /** The width and height of the box one hurts with, in world units. */
  readonly size: number;
  /** How long one flies before it vanishes. */
  readonly flightSeconds: number;
}

/** A projectile that leaves from at the clock time launch, aimed at target. */
export function launchSpit(
  launch: number,
  from: Vec,
  target: Vec,
): SpitProjectile {
  return { launch, from, dir: target.sub(from).normalized() };
}

/** The boxes, in launch order, of the projectiles still in flight at clock time now. */
export function spitHazards(
  spits: readonly SpitProjectile[],
  now: number,
  { speed, size, flightSeconds }: SpitKind,
): Rect[] {
  const half = new Vec(size / 2, size / 2);
  return spits
    .filter(({ launch }) => !reached(now, launch + flightSeconds))
    .map(({ launch, from, dir }) => {
      const centre = from.add(dir.scale(speed * (now - launch)));
      return new Rect(centre.sub(half), centre.add(half));
    });
}
