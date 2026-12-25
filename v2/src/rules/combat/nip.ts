import type { Vec } from "../geom/geom";
import { type Clock, reached } from "./health";

/** How many hit points a nip of the companion takes from an enemy. */
export const NIP_DAMAGE = 1;

/**
 * How long an enemy must stay near the companion before the first nip, and the
 * time between nips while one stays near, in seconds. If the companion turns out
 * too strong, raise this.
 */
export const NIP_SECONDS = 3;

/**
 * How near the middle of an enemy's hurt-box must be to the companion's feet for
 * a nip, in world units.
 */
export const NIP_RADIUS = 2.5;

/**
 * How near the critter's feet an enemy must have been defeated for the companion to
 * cheer, in world units.
 */
export const CHEER_RADIUS = 2 * NIP_RADIUS;

/** How long the companion hops when it cheers, in seconds. */
const CHEER_SECONDS = 1;

/** How high the hop of a cheer goes, in world units. */
const CHEER_HOP_HEIGHT = 0.375;

/**
 * How high above the ground the companion is this many seconds after it began to
 * cheer, in world units: one hop, and then 0.
 */
export function cheerHop(seconds: number): number {
  return seconds < CHEER_SECONDS
    ? CHEER_HOP_HEIGHT * Math.sin((Math.PI * seconds) / CHEER_SECONDS)
    : 0;
}

/**
 * Decides when the companion nips, and whom: the nearest enemy within NIP_RADIUS,
 * every NIP_SECONDS for as long as one is there.
 */
export class Nipper {
  private readonly clock: Clock;
  /** When the wait for the next nip began; undefined while no enemy is near. */
  private waitingSince?: number;

  constructor(clock: Clock) {
    this.clock = clock;
  }

  /**
   * Takes where the companion's feet are and the middles of the enemies that it
   * can nip now, and returns the index of the one that it nips, the first on a
   * tie, or undefined when no nip is due. The wait starts over when none is near.
   * The gaps between nips stay exactly NIP_SECONDS however the calls fall, but a
   * long time without a call gives one nip, not several in a row.
   */
  step(pos: Vec, enemies: readonly Vec[]): number | undefined {
    let target: number | undefined;
    let nearest = Infinity;
    enemies.forEach((enemy, i) => {
      const distance = enemy.sub(pos).len();
      if (distance <= NIP_RADIUS && distance < nearest) {
        target = i;
        nearest = distance;
      }
    });
    if (target === undefined) {
      this.reset();
      return undefined;
    }
    const now = this.clock();
    this.waitingSince ??= now;
    const due = this.waitingSince + NIP_SECONDS;
    if (!reached(now, due)) {
      return undefined;
    }
    this.waitingSince = reached(now, due + NIP_SECONDS) ? now : due;
    return target;
  }

  /** Starts the wait over, as after a nap or with another companion. */
  reset(): void {
    this.waitingSince = undefined;
  }
}
