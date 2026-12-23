import { WORLD_PIXELS_PER_UNIT } from "../anim/pose";
import { Rect, Vec } from "../geom/geom";
import { hurtBox } from "./boxes";
import { Charge } from "./charge";
import { MIN_TELEGRAPH_SECONDS } from "./enemies";
import type { EnemyDef } from "./enemies";
import { FlyWave } from "./flywave";
import type { Clock } from "./health";
import { Hop } from "./hop";
import { Puff } from "./puff";
import { Roll } from "./roll";

/** The width and height of an enemy's sprite box, in world units. */
export const ENEMY_SIZE = 1;

/**
 * Where an enemy is in its attack cycle, in this order:
 *
 * - idle: waits in place until the critter comes near
 * - telegraph: the wind-up the child can see; nothing hurts during it
 * - attack: the only phase in which anything can hurt the critter
 * - recover: the pause after an attack, the moment to hit back
 */
export type Phase = "idle" | "telegraph" | "attack" | "recover";

/** What an enemy does during one step. */
export interface Action {
  readonly phase: Phase;
  /** How far the enemy wants to move in this step, in world units. */
  readonly move: Vec;
  /** The boxes that hurt the critter in this step; only an attack has any. */
  readonly hazards: readonly Rect[];
}

/** An enemy's state machine. */
export interface Behaviour {
  /**
   * Moves the state machine on to the clock's time and returns what the enemy
   * at self does in this step about the critter at target. Both are the points
   * where the feet touch the ground, in world units.
   */
  step(self: Vec, target: Vec): Action;

  /**
   * Tells the behaviour that scenery or the map's edge cut the move of the last
   * step short, and returns what the enemy does for the rest of that step. Only
   * behaviours whose attack ends at a wall have it.
   */
  blocked?(): Action;

  /**
   * Whether the enemy can be hit while phase is the phase of its last action.
   * An enemy whose behaviour does not have it can always be hit.
   */
  vulnerable?(phase: Phase): boolean;
}

/**
 * The state machine that def names, reading game time from clock. Throws,
 * naming the enemy, for a telegraph under MIN_TELEGRAPH_SECONDS, a behaviour it
 * does not know and, except for hop_toward, a speed that is not positive.
 */
export function newBehaviour(def: EnemyDef, clock: Clock): Behaviour {
  const { behaviour, telegraphSeconds } = def;
  const owner = `enemy "${def.id}"`;
  if (telegraphSeconds < MIN_TELEGRAPH_SECONDS) {
    throw new Error(
      `${owner}: telegraph ${telegraphSeconds} is below the minimum ${MIN_TELEGRAPH_SECONDS}`,
    );
  }
  const speed = def.speed / WORLD_PIXELS_PER_UNIT;
  const requireSpeed = (what: string) => {
    if (speed <= 0) {
      throw new Error(
        `${owner}: ${behaviour} needs a positive ${what}, got ${def.speed}`,
      );
    }
  };
  switch (behaviour) {
    case "hop_toward":
      return new Hop(clock, telegraphSeconds, speed);
    case "charge":
      requireSpeed("speed");
      return new Charge(clock, telegraphSeconds, speed);
    case "puff":
      requireSpeed("spore speed");
      return new Puff(clock, telegraphSeconds, speed);
    case "roll":
      requireSpeed("speed");
      return new Roll(clock, telegraphSeconds, speed);
    case "fly_wave":
      requireSpeed("speed");
      return new FlyWave(clock, telegraphSeconds, speed);
    default:
      throw new Error(`${owner}: unknown behaviour "${String(behaviour)}"`);
  }
}

/** The action of an enemy that stands still and hurts nothing. */
export function rest(phase: Phase): Action {
  return { phase, move: new Vec(0, 0), hazards: [] };
}

/** The sprite box of an enemy at pos: the middle of its bottom edge is pos. */
export function enemyBox(pos: Vec): Rect {
  return new Rect(
    new Vec(pos.x - ENEMY_SIZE / 2, pos.y - ENEMY_SIZE),
    new Vec(pos.x + ENEMY_SIZE / 2, pos.y),
  );
}

/** The box that the body of an enemy at pos hurts with. */
export function bodyHazard(pos: Vec): Rect {
  return hurtBox(enemyBox(pos));
}
