import type { Animation, Character } from "./character";
import { addAnimation } from "./motion";
import { restPose } from "./pose";
import type { PartPose } from "./pose";

/**
 * How many seconds the animator takes to blend fully from idle to walk or back,
 * so that starting and stopping are soft.
 */
export const BLEND_TIME = 0.1;

/**
 * How close walk's weight must come to 0 or 1 to be taken as there, so that
 * summed steps like 1/60 s end the blend exactly.
 */
const BLEND_SNAP = 1e-9;

/** An animation that plays on top of idle and walk. */
export type ActionName = "swing" | "hurt" | "nap";

/**
 * Plays one character's idle and walk animations from frame times, and on top
 * of them at most one action whose time the caller sets. It reads no clock: the
 * same sequence of update and setAction calls always gives the same poses. A
 * new animator stands still at the start of its idle animation.
 */
export class Animator {
  private readonly character: Character;
  /** Seconds of idle played. */
  private idleTime = 0;
  /** Seconds of walking played. */
  private walkTime = 0;
  /** Walk's share of the pose, from 0 (only idle) to 1 (only walk). */
  private walkWeight = 0;
  private action: Animation = [];
  /** Seconds into the action. */
  private actionTime = 0;

  constructor(character: Character) {
    this.character = character;
  }

  /**
   * Advances the animations by dt seconds. Idle time always advances, walk time
   * only while walking. Walk's weight moves evenly toward 1 while walking and
   * toward 0 while standing, and takes BLEND_TIME to cross.
   */
  update(dt: number, walking: boolean): void {
    this.idleTime += dt;
    if (walking) {
      this.walkTime += dt;
    }
    this.walkWeight = blend(this.walkWeight, walking ? 1 : 0, dt / BLEND_TIME);
  }

  /**
   * Makes pose add the named action at t seconds into it, until the next
   * setAction. The caller owns the action's timing: update does not advance t.
   * Undefined clears the action, and an action the character has no animation
   * for adds nothing.
   */
  setAction(name: ActionName | undefined, t: number): void {
    this.action = name === undefined ? [] : this.character[name];
    this.actionTime = t;
  }

  /**
   * Where every part of the named view sits now, in drawing order; a view the
   * character lacks gives the down view. Idle and walk share the pose by walk's
   * weight, and the action comes on top at full strength. Mirroring is left to
   * the caller.
   */
  pose(view: string): PartPose[] {
    const { layout, idle, walk } = this.character;
    const rest = layout.view(view).parts.map(restPose);
    const idling = addAnimation(rest, idle, this.idleTime, 1 - this.walkWeight);
    const moving = addAnimation(idling, walk, this.walkTime, this.walkWeight);
    return addAnimation(moving, this.action, this.actionTime, 1);
  }
}

/** The weight moved toward target by at most step, without passing it. */
function blend(weight: number, target: number, step: number): number {
  const left = target - weight;
  return Math.abs(left) - step < BLEND_SNAP
    ? target
    : weight + Math.sign(left) * step;
}
