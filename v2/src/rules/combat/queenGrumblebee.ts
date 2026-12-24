import { Rect, Vec } from "../geom/geom";
import { hurtBox } from "./boxes";
import type { Preset } from "./enemies";
import { reached } from "./health";
import type { Clock } from "./health";
import { launchSpit, spitHazards } from "./spit";
import type { SpitKind, SpitProjectile } from "./spit";

/** The width and height of the Queen's sprite box, in world units. */
export const QUEEN_SIZE = 3;

/** How many stars the Queen starts with; each hit while she rests takes one. */
export const QUEEN_STARS = 5;

/**
 * How near the critter must come before the Queen starts her script, in world
 * units. Once started, the script loops.
 */
const NOTICE_RANGE = 6;

/** How long the Queen buzzes in place before a pass. */
const FLY_WIND_UP_SECONDS = 1;

/** How fast a pass goes forward along its line, in world units per second. */
const FLY_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 4.375,
  "little-explorer": 2.8125,
};

/** The longest a pass lasts when no wall stops it first. */
const FLY_MAX_SECONDS = 1.5;

/** How far a pass sways to each side of its line, in world units. */
const FLY_AMPLITUDE = 1;

/** How long one full sway takes, to both sides and back to the line. */
const FLY_WAVE_SECONDS = 0.5;

/** How long the Queen puffs up before she spits. */
const SPIT_WIND_UP_SECONDS = 1;

/** How many honey-blobs one spit sends. */
const BLOBS = 3;

/** The time between the launch of one honey-blob and the next. */
const BLOB_EVERY_SECONDS = 0.5;

/**
 * How fast a honey-blob flies, in world units per second: well below the
 * critter's walk, so that a child can step aside.
 */
const BLOB_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 2.8125,
  "little-explorer": 1.875,
};

/** How long a honey-blob flies before it vanishes. It is the same on every preset. */
const BLOB_FLIGHT_SECONDS = 3;

/** The width and height of the box a honey-blob hurts with, in world units. */
const BLOB_SIZE = 0.875;

/** How long a spit lasts: until the last honey-blob vanishes. */
const SPIT_SECONDS = (BLOBS - 1) * BLOB_EVERY_SECONDS + BLOB_FLIGHT_SECONDS;

/** How long the Queen rests on her root knot after a spit. */
const REST_SECONDS = 3;

/**
 * Where the Queen is in her script. After idle the stages loop in this order:
 *
 * - idle: waits in place until the critter comes near
 * - fly_wind_up: the wind-up before a pass; nothing hurts
 * - fly: flies a wavy pass; her body hurts
 * - spit_wind_up: the wind-up before a spit; nothing hurts
 * - spit: sends honey-blobs; only they hurt
 * - rest: the pause on her root knot, the only stage in which she can be hit
 */
export type QueenStage =
  "idle" | "fly_wind_up" | "fly" | "spit_wind_up" | "spit" | "rest";

/** What the Queen does during one step. */
export interface QueenAction {
  readonly stage: QueenStage;
  /** How far the Queen wants to move in this step; only a pass moves her. */
  readonly move: Vec;
  /** The boxes that hurt the critter in this step. */
  readonly hazards: readonly Rect[];
}

/**
 * The Queen Grumblebee's phase script, with v1's stages and times.
 *
 * Unlike the Crab's scuttle, a pass may go in any direction. So her room must
 * have no doorway within NOTICE_RANGE of where she starts, as with the Grub.
 */
export class QueenScript {
  private readonly clock: Clock;
  private readonly flySpeed: number;
  private readonly blobs: SpitKind;

  private stage: QueenStage = "idle";
  /** The clock time at which the stage began. */
  private start = 0;
  /** The unit direction of the pass's line; undefined until it is picked. */
  private dir?: Vec;
  /** How far the pass has come from where it began, in world units. */
  private covered = new Vec(0, 0);
  /** The honey-blobs that the spit has launched so far. */
  private launched: SpitProjectile[] = [];

  /** On Little Explorer the pass and the blobs are slower, no stage is longer. */
  constructor(clock: Clock, preset: Preset) {
    this.clock = clock;
    this.flySpeed = FLY_SPEED[preset];
    this.blobs = {
      speed: BLOB_SPEED[preset],
      size: BLOB_SIZE,
      flightSeconds: BLOB_FLIGHT_SECONDS,
    };
  }

  /**
   * Moves the script on to the clock's time and returns what the Queen at self
   * does in this step about the critter at target. Both are the points where
   * the feet touch the ground, in world units.
   *
   * Each stage begins at the exact time the one before it ended, so the script
   * plays the same however the steps fall. The line of a pass is picked in the
   * first step of its wind-up and never changes; she sways to both sides of it
   * while she flies. The step in which a pass ends is still a pass. Each blob is
   * aimed at the critter in the step that launches it.
   */
  step(self: Vec, target: Vec): QueenAction {
    const now = this.clock();
    for (;;) {
      switch (this.stage) {
        case "idle":
          if (target.sub(self).len() > NOTICE_RANGE) {
            return still("idle");
          }
          this.enter("fly_wind_up", now);
          break;
        case "fly_wind_up": {
          this.dir ??= target.sub(self).normalized();
          const end = this.start + FLY_WIND_UP_SECONDS;
          if (!reached(now, end)) {
            return still("fly_wind_up");
          }
          this.enter("fly", end);
          break;
        }
        case "fly":
          return this.fly(self, now);
        case "spit_wind_up": {
          const end = this.start + SPIT_WIND_UP_SECONDS;
          if (!reached(now, end)) {
            return still("spit_wind_up");
          }
          this.enter("spit", end);
          break;
        }
        case "spit": {
          const end = this.start + SPIT_SECONDS;
          if (!reached(now, end)) {
            return this.spit(self, target, now);
          }
          this.enter("rest", end);
          break;
        }
        case "rest": {
          const end = this.start + REST_SECONDS;
          if (!reached(now, end)) {
            return still("rest");
          }
          this.enter("fly_wind_up", end);
          break;
        }
      }
    }
  }

  /**
   * Tells the script that a wall or the map's edge cut the move of the last
   * step short, and returns what the Queen does for the rest of that step. A
   * pass stops there and the wind-up of the spit starts now; when that step
   * ended the pass already, the wind-up keeps its start.
   */
  blocked(): QueenAction {
    if (this.stage === "fly") {
      this.enter("spit_wind_up", this.clock());
    }
    return still(this.stage);
  }

  /** Whether the Queen can be hit now: only while she rests. */
  vulnerable(): boolean {
    return this.stage === "rest";
  }

  /**
   * Ends a rest early, as a hit that lands does: the wind-up of the pass starts
   * now and lasts its full time. Does nothing in any other stage.
   */
  wake(): void {
    if (this.stage === "rest") {
      this.enter("fly_wind_up", this.clock());
    }
  }

  private fly(self: Vec, now: number): QueenAction {
    const end = this.start + FLY_MAX_SECONDS;
    const ended = reached(now, end);
    const total = this.flown(ended ? FLY_MAX_SECONDS : now - this.start);
    const move = total.sub(this.covered);
    this.covered = total;
    if (ended) {
      this.enter("spit_wind_up", end);
    }
    return { stage: "fly", move, hazards: [hurtBox(queenBox(self))] };
  }

  /** How far a pass has come from where it began after seconds of flight. */
  private flown(seconds: number): Vec {
    const dir = this.dir ?? new Vec(0, 0);
    const side = new Vec(-dir.y, dir.x);
    const sway =
      FLY_AMPLITUDE * Math.sin((2 * Math.PI * seconds) / FLY_WAVE_SECONDS);
    return dir.scale(this.flySpeed * seconds).add(side.scale(sway));
  }

  private spit(self: Vec, target: Vec, now: number): QueenAction {
    const middle = self.sub(new Vec(0, QUEEN_SIZE / 2));
    while (this.launched.length < BLOBS) {
      const launch = this.start + this.launched.length * BLOB_EVERY_SECONDS;
      if (!reached(now, launch)) {
        break;
      }
      this.launched.push(launchSpit(launch, middle, target));
    }
    return {
      ...still("spit"),
      hazards: spitHazards(this.launched, now, this.blobs),
    };
  }

  /** Starts stage at the clock time start, with nothing left of its last round. */
  private enter(stage: QueenStage, start: number): void {
    this.stage = stage;
    this.start = start;
    if (stage === "fly_wind_up") {
      this.dir = undefined;
    } else if (stage === "fly") {
      this.covered = new Vec(0, 0);
    } else if (stage === "spit") {
      this.launched = [];
    }
  }
}

/** The action of a Queen that stays in place and hurts nothing. */
function still(stage: QueenStage): QueenAction {
  return { stage, move: new Vec(0, 0), hazards: [] };
}

/** The sprite box of a Queen at pos: the middle of its bottom edge is pos. */
function queenBox(pos: Vec): Rect {
  return new Rect(
    new Vec(pos.x - QUEEN_SIZE / 2, pos.y - QUEEN_SIZE),
    new Vec(pos.x + QUEEN_SIZE / 2, pos.y),
  );
}
