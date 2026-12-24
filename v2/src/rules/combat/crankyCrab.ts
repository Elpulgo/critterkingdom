import { Rect, Vec } from "../geom/geom";
import { hurtBox } from "./boxes";
import type { Preset } from "./enemies";
import { reached } from "./health";
import type { Clock } from "./health";
import { launchSpit, spitHazards } from "./spit";
import type { SpitKind, SpitProjectile } from "./spit";

/** The width and height of the Crab's sprite box, in world units. */
export const CRAB_SIZE = 3;

/** How many stars the Crab starts with; each hit while it is tired takes one. */
export const CRAB_STARS = 5;

/**
 * How near the critter must come before the Crab starts its script, in world
 * units. Once started, the script loops.
 */
const NOTICE_RANGE = 6;

/** How long the Crab clacks its claws before a scuttle. */
const SCUTTLE_WIND_UP_SECONDS = 1;

/** How fast the Crab scuttles, in world units per second. */
const SCUTTLE_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 5,
  "little-explorer": 3.125,
};

/** The longest a scuttle lasts when no wall stops it first. */
const SCUTTLE_MAX_SECONDS = 1.5;

/** How long the Crab puffs up before it spits. */
const BUBBLE_WIND_UP_SECONDS = 1;

/** How many bubbles one spit sends. */
const BUBBLES = 3;

/** The time between the launch of one bubble and the next. */
const BUBBLE_EVERY_SECONDS = 0.5;

/**
 * How fast a bubble flies, in world units per second: well below the critter's
 * walk, so that a child can step aside.
 */
const BUBBLE_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 2.8125,
  "little-explorer": 1.875,
};

/** How long a bubble flies before it vanishes. It is the same on every preset. */
const BUBBLE_FLIGHT_SECONDS = 3;

/** The width and height of the box a bubble hurts with, in world units. */
const BUBBLE_SIZE = 0.875;

/** How long a spit lasts: until the last bubble vanishes. */
const BUBBLE_SPIT_SECONDS =
  (BUBBLES - 1) * BUBBLE_EVERY_SECONDS + BUBBLE_FLIGHT_SECONDS;

/** How long the Crab is tired after a spit. */
const TIRED_SECONDS = 3;

/**
 * Where the Crab is in its script. After idle the stages loop in this order:
 *
 * - idle: waits in place until the critter comes near
 * - scuttle_wind_up: the wind-up before a scuttle; nothing hurts
 * - scuttle: runs sideways in a straight line; its body hurts
 * - bubble_wind_up: the wind-up before a spit; nothing hurts
 * - bubble_spit: sends bubbles; only they hurt
 * - tired: the pause after a spit, the only stage in which it can be hit
 */
export type CrabStage =
  | "idle"
  | "scuttle_wind_up"
  | "scuttle"
  | "bubble_wind_up"
  | "bubble_spit"
  | "tired";

/** What the Crab does during one step. */
export interface CrabAction {
  readonly stage: CrabStage;
  /**
   * How far the Crab wants to move in this step. Only a scuttle moves it, and
   * only along x.
   */
  readonly move: Vec;
  /** The boxes that hurt the critter in this step. */
  readonly hazards: readonly Rect[];
}

/**
 * The Cranky Crab's phase script, with v1's stages and times.
 *
 * Unlike the Grub's roll, a scuttle never changes y. So a Crab that stands off
 * the row of every doorway cannot leave its room, however far a scuttle goes.
 */
export class CrabScript {
  private readonly clock: Clock;
  private readonly scuttleSpeed: number;
  private readonly bubbles: SpitKind;

  private stage: CrabStage = "idle";
  /** The clock time at which the stage began. */
  private start = 0;
  /** The unit direction of the scuttle, along x; undefined until it is picked. */
  private dir?: Vec;
  /** How far the scuttle has come, in world units. */
  private covered = 0;
  /** The bubbles that the spit has launched so far. */
  private launched: SpitProjectile[] = [];

  /** On Little Explorer the scuttle and the bubbles are slower, no stage is longer. */
  constructor(clock: Clock, preset: Preset) {
    this.clock = clock;
    this.scuttleSpeed = SCUTTLE_SPEED[preset];
    this.bubbles = {
      speed: BUBBLE_SPEED[preset],
      size: BUBBLE_SIZE,
      flightSeconds: BUBBLE_FLIGHT_SECONDS,
    };
  }

  /**
   * Moves the script on to the clock's time and returns what the Crab at self
   * does in this step about the critter at target. Both are the points where
   * the feet touch the ground, in world units.
   *
   * Each stage begins at the exact time the one before it ended, so the script
   * plays the same however the steps fall. The side a scuttle goes to is picked
   * in the first step of its wind-up and never changes. The step in which a
   * scuttle ends is still a scuttle. Each bubble is aimed at the critter in the
   * step that launches it.
   */
  step(self: Vec, target: Vec): CrabAction {
    const now = this.clock();
    for (;;) {
      switch (this.stage) {
        case "idle":
          if (target.sub(self).len() > NOTICE_RANGE) {
            return rest("idle");
          }
          this.enter("scuttle_wind_up", now);
          break;
        case "scuttle_wind_up": {
          this.dir ??= scuttleDir(self, target);
          const end = this.start + SCUTTLE_WIND_UP_SECONDS;
          if (!reached(now, end)) {
            return rest("scuttle_wind_up");
          }
          this.enter("scuttle", end);
          break;
        }
        case "scuttle":
          return this.scuttle(self, now);
        case "bubble_wind_up": {
          const end = this.start + BUBBLE_WIND_UP_SECONDS;
          if (!reached(now, end)) {
            return rest("bubble_wind_up");
          }
          this.enter("bubble_spit", end);
          break;
        }
        case "bubble_spit": {
          const end = this.start + BUBBLE_SPIT_SECONDS;
          if (!reached(now, end)) {
            return this.spit(self, target, now);
          }
          this.enter("tired", end);
          break;
        }
        case "tired": {
          const end = this.start + TIRED_SECONDS;
          if (!reached(now, end)) {
            return rest("tired");
          }
          this.enter("scuttle_wind_up", end);
          break;
        }
      }
    }
  }

  /**
   * Tells the script that a wall or the map's edge cut the move of the last
   * step short, and returns what the Crab does for the rest of that step. A
   * scuttle stops there and the wind-up of the spit starts now; when that step
   * ended the scuttle already, the wind-up keeps its start.
   */
  blocked(): CrabAction {
    if (this.stage === "scuttle") {
      this.enter("bubble_wind_up", this.clock());
    }
    return rest(this.stage);
  }

  /** Whether the Crab can be hit now: only while it is tired. */
  vulnerable(): boolean {
    return this.stage === "tired";
  }

  /**
   * Ends the tired pause early, as a hit that lands does: the wind-up of the
   * scuttle starts now and lasts its full time. Does nothing in any other stage.
   */
  wake(): void {
    if (this.stage === "tired") {
      this.enter("scuttle_wind_up", this.clock());
    }
  }

  private scuttle(self: Vec, now: number): CrabAction {
    const end = this.start + SCUTTLE_MAX_SECONDS;
    const ended = reached(now, end);
    const total =
      this.scuttleSpeed * (ended ? SCUTTLE_MAX_SECONDS : now - this.start);
    const move = (this.dir ?? new Vec(0, 0)).scale(total - this.covered);
    this.covered = total;
    if (ended) {
      this.enter("bubble_wind_up", end);
    }
    return { stage: "scuttle", move, hazards: [hurtBox(crabBox(self))] };
  }

  private spit(self: Vec, target: Vec, now: number): CrabAction {
    const middle = self.sub(new Vec(0, CRAB_SIZE / 2));
    while (this.launched.length < BUBBLES) {
      const launch = this.start + this.launched.length * BUBBLE_EVERY_SECONDS;
      if (!reached(now, launch)) {
        break;
      }
      this.launched.push(launchSpit(launch, middle, target));
    }
    return {
      ...rest("bubble_spit"),
      hazards: spitHazards(this.launched, now, this.bubbles),
    };
  }

  /** Starts stage at the clock time start, with nothing left of its last round. */
  private enter(stage: CrabStage, start: number): void {
    this.stage = stage;
    this.start = start;
    if (stage === "scuttle_wind_up") {
      this.dir = undefined;
    } else if (stage === "scuttle") {
      this.covered = 0;
    } else if (stage === "bubble_spit") {
      this.launched = [];
    }
  }
}

/**
 * The unit direction of a scuttle from self: to the side on which target is, and
 * to the right when it is exactly above or below.
 */
function scuttleDir(self: Vec, target: Vec): Vec {
  return new Vec(target.x < self.x ? -1 : 1, 0);
}

/** The action of a Crab that stands still and hurts nothing. */
function rest(stage: CrabStage): CrabAction {
  return { stage, move: new Vec(0, 0), hazards: [] };
}

/** The sprite box of a Crab at pos: the middle of its bottom edge is pos. */
function crabBox(pos: Vec): Rect {
  return new Rect(
    new Vec(pos.x - CRAB_SIZE / 2, pos.y - CRAB_SIZE),
    new Vec(pos.x + CRAB_SIZE / 2, pos.y),
  );
}
