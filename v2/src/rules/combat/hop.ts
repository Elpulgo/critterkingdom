import { Vec } from "../geom/geom";
import { bodyHazard, rest } from "./behaviour";
import type { Action, Behaviour, Phase } from "./behaviour";
import { reached } from "./health";
import type { Clock } from "./health";

/** How near the critter must come before the enemy winds up, in world units. */
const NOTICE_RANGE = 3;

/** How long one hop lasts; it covers the enemy's speed times this. */
const HOP_SECONDS = 0.5;

/** How long the enemy rests after it landed. */
const RECOVER_SECONDS = 0.6;

/**
 * The hop_toward behaviour: when the critter is near, the enemy winds up, hops
 * once to where the critter was when the hop began, hurting with its body only
 * while it is in the air, and rests.
 */
export class Hop implements Behaviour {
  private readonly clock: Clock;
  private readonly telegraphSeconds: number;
  private readonly speed: number;

  private phase: Phase = "idle";
  /** The clock time at which the phase began. */
  private start = 0;
  /** The unit direction of the hop. */
  private dir = new Vec(0, 0);
  /** How far the hop has come, in world units. */
  private covered = 0;

  /** The speed is in world units per second. */
  constructor(clock: Clock, telegraphSeconds: number, speed: number) {
    this.clock = clock;
    this.telegraphSeconds = telegraphSeconds;
    this.speed = speed;
  }

  /**
   * Each phase begins at the exact time the one before it ended, so a hop is as
   * long and goes as far however the steps fall. The step in which the enemy
   * lands is still an attack, so every hop has a step that hurts.
   */
  step(self: Vec, target: Vec): Action {
    const now = this.clock();
    if (this.phase === "recover") {
      if (!reached(now, this.start + RECOVER_SECONDS)) {
        return rest("recover");
      }
      this.phase = "idle";
    }
    if (this.phase === "idle") {
      if (target.sub(self).len() > NOTICE_RANGE) {
        return rest("idle");
      }
      this.phase = "telegraph";
      this.start = now;
    }
    if (this.phase === "telegraph") {
      const end = this.start + this.telegraphSeconds;
      if (!reached(now, end)) {
        return rest("telegraph");
      }
      this.phase = "attack";
      this.start = end;
      this.dir = target.sub(self).normalized();
      this.covered = 0;
    }

    const end = this.start + HOP_SECONDS;
    const landed = reached(now, end);
    const total = this.speed * (landed ? HOP_SECONDS : now - this.start);
    const move = this.dir.scale(total - this.covered);
    this.covered = total;
    if (landed) {
      this.phase = "recover";
      this.start = end;
    }
    return { phase: "attack", move, hazards: [bodyHazard(self)] };
  }
}
