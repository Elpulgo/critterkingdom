import { Vec } from "../geom/geom";
import { bodyHazard, rest } from "./behaviour";
import type { Action, Behaviour, Phase } from "./behaviour";
import { reached } from "./health";
import type { Clock } from "./health";

/** How near the critter must come before the enemy shakes, in world units. */
const NOTICE_RANGE = 4;

/** How far one charge runs, in world units. */
const CHARGE_DISTANCE = 4.5;

/** How long the enemy stands puffed out after a charge. */
const RECOVER_SECONDS = 1;

/**
 * The charge behaviour: when the critter is near, the enemy picks the line to
 * it and shakes, runs CHARGE_DISTANCE along that line, hurting with its body
 * only while it runs, and rests. The line never changes once it is picked, so a
 * child who steps aside during the shake is safe.
 */
export class Charge implements Behaviour {
  private readonly clock: Clock;
  private readonly telegraphSeconds: number;
  private readonly speed: number;

  private phase: Phase = "idle";
  /** The clock time at which the phase began. */
  private start = 0;
  /** The unit direction of the charge. */
  private dir = new Vec(0, 0);
  /** How far the charge has come, in world units. */
  private covered = 0;

  /** The speed is in world units per second and must be positive. */
  constructor(clock: Clock, telegraphSeconds: number, speed: number) {
    this.clock = clock;
    this.telegraphSeconds = telegraphSeconds;
    this.speed = speed;
  }

  /**
   * Each phase begins at the exact time the one before it ended, so a charge
   * goes as far however the steps fall. The step in which the charge ends is
   * still an attack, so every charge has a step that hurts.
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
      const way = target.sub(self);
      if (way.len() > NOTICE_RANGE) {
        return rest("idle");
      }
      this.phase = "telegraph";
      this.start = now;
      this.dir = way.normalized();
    }
    if (this.phase === "telegraph") {
      const end = this.start + this.telegraphSeconds;
      if (!reached(now, end)) {
        return rest("telegraph");
      }
      this.phase = "attack";
      this.start = end;
      this.covered = 0;
    }

    const end = this.start + CHARGE_DISTANCE / this.speed;
    const arrived = reached(now, end);
    const total = arrived ? CHARGE_DISTANCE : this.speed * (now - this.start);
    const move = this.dir.scale(total - this.covered);
    this.covered = total;
    if (arrived) {
      this.phase = "recover";
      this.start = end;
    }
    return { phase: "attack", move, hazards: [bodyHazard(self)] };
  }

  /**
   * Ends the charge where it is and rests from now on. The enemy never pushes
   * on against a wall or slides along it, towards a child who stepped aside. A
   * charge that its last step ended already keeps the start of its rest.
   */
  blocked(): Action {
    if (this.phase === "attack") {
      this.phase = "recover";
      this.start = this.clock();
    }
    return rest(this.phase);
  }
}
