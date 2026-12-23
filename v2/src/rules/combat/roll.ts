import { Vec } from "../geom/geom";
import { bodyHazard, rest } from "./behaviour";
import type { Action, Behaviour, Phase } from "./behaviour";
import { reached } from "./health";
import type { Clock } from "./health";

/** How near the critter must come before the enemy winds up, in world units. */
const NOTICE_RANGE = 4;

/** How far one roll runs, in world units. */
const ROLL_DISTANCE = 4;

/** How long the enemy is dizzy after a roll. */
const DIZZY_SECONDS = 1.2;

/**
 * The roll behaviour: when the critter is near, the enemy picks the line to it
 * and winds up, rolls ROLL_DISTANCE along that line, hurting with its body only
 * while it rolls, and stops dizzy, the only time it can be hit. The line never
 * changes once it is picked, so a child who steps aside during the wind-up is
 * safe.
 */
export class Roll implements Behaviour {
  private readonly clock: Clock;
  private readonly telegraphSeconds: number;
  private readonly speed: number;

  private phase: Phase = "idle";
  /** The clock time at which the phase began. */
  private start = 0;
  /** The unit direction of the roll. */
  private dir = new Vec(0, 0);
  /** How far the roll has come, in world units. */
  private covered = 0;

  /** The speed is in world units per second and must be positive. */
  constructor(clock: Clock, telegraphSeconds: number, speed: number) {
    this.clock = clock;
    this.telegraphSeconds = telegraphSeconds;
    this.speed = speed;
  }

  /**
   * Each phase begins at the exact time the one before it ended, so a roll goes
   * as far however the steps fall. The step in which the roll ends is still an
   * attack, so every roll has a step that hurts.
   */
  step(self: Vec, target: Vec): Action {
    const now = this.clock();
    if (this.phase === "recover") {
      if (!reached(now, this.start + DIZZY_SECONDS)) {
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

    const end = this.start + ROLL_DISTANCE / this.speed;
    const arrived = reached(now, end);
    const total = arrived ? ROLL_DISTANCE : this.speed * (now - this.start);
    const move = this.dir.scale(total - this.covered);
    this.covered = total;
    if (arrived) {
      this.phase = "recover";
      this.start = end;
    }
    return { phase: "attack", move, hazards: [bodyHazard(self)] };
  }

  /**
   * Ends the roll where it is; the enemy is dizzy from now on. It never pushes
   * on against a wall or slides along it, towards a child who stepped aside. A
   * roll that its last step ended already keeps the start of its dizziness.
   */
  blocked(): Action {
    if (this.phase === "attack") {
      this.phase = "recover";
      this.start = this.clock();
    }
    return rest(this.phase);
  }

  /** Only while it is dizzy. */
  vulnerable(phase: Phase): boolean {
    return phase === "recover";
  }
}
