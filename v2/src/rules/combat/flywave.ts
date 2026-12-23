import { Vec } from "../geom/geom";
import { bodyHazard, rest } from "./behaviour";
import type { Action, Behaviour, Phase } from "./behaviour";
import { reached } from "./health";
import type { Clock } from "./health";

/** How near the critter must come before the enemy buzzes, in world units. */
const NOTICE_RANGE = 3.5;

/** How far one flight goes along its line, in world units. */
const FLIGHT_DISTANCE = 3;

/** How far a flight sways to each side of its line, in world units. */
const SWAY = 0.5;

/** How long the enemy rests after a flight. */
const RECOVER_SECONDS = 0.8;

/**
 * The fly_wave behaviour: when the critter is near, the enemy picks the line to
 * it and buzzes, flies FLIGHT_DISTANCE along that line in one full sway that
 * starts and ends on the line, hurting with its body only while it flies, and
 * rests. The line never changes once it is picked, so a child who steps aside
 * during the buzz is safe.
 *
 * A wall does not end the flight, unlike a charge or a roll: the enemy slides
 * along it.
 */
export class FlyWave implements Behaviour {
  private readonly clock: Clock;
  private readonly telegraphSeconds: number;
  private readonly speed: number;

  private phase: Phase = "idle";
  /** The clock time at which the phase began. */
  private start = 0;
  /** The unit direction of the flight. */
  private dir = new Vec(0, 0);
  /** How far the flight has come from where it began, in world units. */
  private covered = new Vec(0, 0);

  /** The speed is in world units per second and must be positive. */
  constructor(clock: Clock, telegraphSeconds: number, speed: number) {
    this.clock = clock;
    this.telegraphSeconds = telegraphSeconds;
    this.speed = speed;
  }

  /**
   * Each phase begins at the exact time the one before it ended, so a flight
   * goes the same way however the steps fall. The step in which the flight ends
   * is still an attack, so every flight has a step that hurts.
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
      this.covered = new Vec(0, 0);
    }

    const seconds = FLIGHT_DISTANCE / this.speed;
    const end = this.start + seconds;
    const arrived = reached(now, end);
    const total = this.flown(arrived ? 1 : (now - this.start) / seconds);
    const move = total.sub(this.covered);
    this.covered = total;
    if (arrived) {
      this.phase = "recover";
      this.start = end;
    }
    return { phase: "attack", move, hazards: [bodyHazard(self)] };
  }

  /** How far the flight has come when part of it, from 0 to 1, is done. */
  private flown(part: number): Vec {
    const side = new Vec(-this.dir.y, this.dir.x);
    return this.dir
      .scale(FLIGHT_DISTANCE * part)
      .add(side.scale(SWAY * Math.sin(2 * Math.PI * part)));
  }
}
