import { Rect, Vec } from "../geom/geom";

/** What a boss does during one step. */
export interface BossAction<Stage extends string = string> {
  /** Where the boss is in its script; every script begins at "idle". */
  readonly stage: Stage;
  /** How far the boss wants to move in this step, in world units. */
  readonly move: Vec;
  /** The boxes that hurt the critter in this step. */
  readonly hazards: readonly Rect[];
}

/** A boss's phase script. */
export interface BossScript {
  /**
   * Moves the script on to the clock's time and returns what the boss at self
   * does in this step about the critter at target. Both are the points where
   * the feet touch the ground, in world units.
   */
  step(self: Vec, target: Vec): BossAction;

  /**
   * Tells the script that a wall or the map's edge cut the move of the last
   * step short, and returns what the boss does for the rest of that step.
   */
  blocked(): BossAction;

  /** Whether the boss can be hit now: only in one stage of its script. */
  vulnerable(): boolean;

  /**
   * Ends the vulnerable stage early, as a hit that lands does, and starts the
   * next wind-up. Does nothing in any other stage.
   */
  wake(): void;
}

/** The action of a boss that stays in place and hurts nothing. */
export function still<Stage extends string>(stage: Stage): BossAction<Stage> {
  return { stage, move: new Vec(0, 0), hazards: [] };
}

/**
 * The sprite box of a boss at pos, size world units wide and high: the middle of
 * its bottom edge is pos.
 */
export function bossBox(pos: Vec, size: number): Rect {
  return new Rect(
    new Vec(pos.x - size / 2, pos.y - size),
    new Vec(pos.x + size / 2, pos.y),
  );
}
