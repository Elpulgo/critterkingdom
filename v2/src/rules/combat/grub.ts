import { Rect, Vec } from "../geom/geom";
import { hurtBox } from "./boxes";
import type { Preset } from "./enemies";
import { reached } from "./health";
import type { Clock } from "./health";
import { launchSpit, spitHazards } from "./spit";
import type { SpitKind, SpitProjectile } from "./spit";

/** The width and height of the Grub's sprite box, in world units. */
export const GRUB_SIZE = 2;

/** How many stars the Grub starts with; each hit while it sulks takes one. */
export const GRUB_STARS = 5;

/** How many petals the rolling Grub or one of its blobs takes. */
export const GRUB_DAMAGE = 1;

/**
 * How near the critter must come before the Grub starts its script, in world
 * units. Once started, the script loops.
 */
const NOTICE_RANGE = 6;

/** How long the Grub shakes and tucks in before a roll. */
const ROLL_WIND_UP_SECONDS = 1;

/** How fast the Grub rolls, in world units per second. */
const ROLL_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 5,
  "little-explorer": 3.125,
};

/** The longest a roll lasts when no wall stops it first. */
const ROLL_MAX_SECONDS = 1.5;

/** How long the Grub puffs its cheeks before it spits. */
const SPIT_WIND_UP_SECONDS = 1;

/** How many glow-blobs one spit sends. */
const BLOBS = 3;

/** The time between the launch of one blob and the next. */
const BLOB_EVERY_SECONDS = 0.5;

/**
 * How fast a blob flies, in world units per second: well below the critter's
 * walk, so that a child can step aside.
 */
const BLOB_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 2.8125,
  "little-explorer": 1.875,
};

/**
 * How long a blob flies before it vanishes. It is the same on every preset, so
 * a blob gets 8.4375 units far, and 5.625 on Little Explorer.
 */
const BLOB_FLIGHT_SECONDS = 3;

/** The width and height of the box a blob hurts with, in world units. */
const BLOB_SIZE = 0.875;

/** How long a spit lasts: until the last blob vanishes. */
const SPIT_SECONDS = (BLOBS - 1) * BLOB_EVERY_SECONDS + BLOB_FLIGHT_SECONDS;

/** How long the Grub sulks after a spit. */
const SULK_SECONDS = 3;

/**
 * Where the Grub is in its script. After idle the stages loop in this order:
 *
 * - idle: waits in place until the critter comes near
 * - roll_wind_up: the wind-up before a roll; nothing hurts
 * - roll: rolls in a straight line; its body hurts
 * - spit_wind_up: the wind-up before a spit; nothing hurts
 * - spit: sends glow-blobs; only they hurt
 * - sulk: the tired pause, the only stage in which it can be hit
 */
export type GrubStage =
  "idle" | "roll_wind_up" | "roll" | "spit_wind_up" | "spit" | "sulk";

/** What the Grub does during one step. */
export interface GrubAction {
  readonly stage: GrubStage;
  /** How far the Grub wants to move in this step; only a roll moves it. */
  readonly move: Vec;
  /** The boxes that hurt the critter in this step. */
  readonly hazards: readonly Rect[];
}

/** The Grumbling Grub's phase script, with v1's stages and times. */
export class GrubScript {
  private readonly clock: Clock;
  private readonly rollSpeed: number;
  private readonly blobs: SpitKind;

  private stage: GrubStage = "idle";
  /** The clock time at which the stage began. */
  private start = 0;
  /** The unit direction of the roll; undefined until it is picked. */
  private dir?: Vec;
  /** How far the roll has come, in world units. */
  private covered = 0;
  /** The blobs that the spit has launched so far. */
  private launched: SpitProjectile[] = [];

  /** On Little Explorer the roll and the blobs are slower, no stage is longer. */
  constructor(clock: Clock, preset: Preset) {
    this.clock = clock;
    this.rollSpeed = ROLL_SPEED[preset];
    this.blobs = {
      speed: BLOB_SPEED[preset],
      size: BLOB_SIZE,
      flightSeconds: BLOB_FLIGHT_SECONDS,
    };
  }

  /**
   * Moves the script on to the clock's time and returns what the Grub at self
   * does in this step about the critter at target. Both are the points where
   * the feet touch the ground, in world units.
   *
   * Each stage begins at the exact time the one before it ended, so the script
   * plays the same however the steps fall. The line of a roll is picked in the
   * first step of its wind-up and never changes. The step in which a roll ends
   * is still a roll. Each blob is aimed at the critter in the step that
   * launches it.
   */
  step(self: Vec, target: Vec): GrubAction {
    const now = this.clock();
    for (;;) {
      switch (this.stage) {
        case "idle":
          if (target.sub(self).len() > NOTICE_RANGE) {
            return rest("idle");
          }
          this.enter("roll_wind_up", now);
          break;
        case "roll_wind_up": {
          this.dir ??= target.sub(self).normalized();
          const end = this.start + ROLL_WIND_UP_SECONDS;
          if (!reached(now, end)) {
            return rest("roll_wind_up");
          }
          this.enter("roll", end);
          break;
        }
        case "roll":
          return this.roll(self, now);
        case "spit_wind_up": {
          const end = this.start + SPIT_WIND_UP_SECONDS;
          if (!reached(now, end)) {
            return rest("spit_wind_up");
          }
          this.enter("spit", end);
          break;
        }
        case "spit": {
          const end = this.start + SPIT_SECONDS;
          if (!reached(now, end)) {
            return this.spit(self, target, now);
          }
          this.enter("sulk", end);
          break;
        }
        case "sulk": {
          const end = this.start + SULK_SECONDS;
          if (!reached(now, end)) {
            return rest("sulk");
          }
          this.enter("roll_wind_up", end);
          break;
        }
      }
    }
  }

  /**
   * Tells the script that a wall or the map's edge cut the move of the last
   * step short, and returns what the Grub does for the rest of that step. A
   * roll stops there and the wind-up of the spit starts now; when that step
   * ended the roll already, the wind-up keeps its start.
   */
  blocked(): GrubAction {
    if (this.stage === "roll") {
      this.enter("spit_wind_up", this.clock());
    }
    return rest(this.stage);
  }

  /** Whether the Grub can be hit now: only while it sulks. */
  vulnerable(): boolean {
    return this.stage === "sulk";
  }

  /**
   * Ends a sulk early, as a hit that lands does: the wind-up of the roll starts
   * now and lasts its full time. Does nothing in any other stage.
   */
  wake(): void {
    if (this.stage === "sulk") {
      this.enter("roll_wind_up", this.clock());
    }
  }

  private roll(self: Vec, now: number): GrubAction {
    const end = this.start + ROLL_MAX_SECONDS;
    const ended = reached(now, end);
    const total =
      this.rollSpeed * (ended ? ROLL_MAX_SECONDS : now - this.start);
    const move = (this.dir ?? new Vec(0, 0)).scale(total - this.covered);
    this.covered = total;
    if (ended) {
      this.enter("spit_wind_up", end);
    }
    return { stage: "roll", move, hazards: [hurtBox(grubBox(self))] };
  }

  private spit(self: Vec, target: Vec, now: number): GrubAction {
    const mouth = self.sub(new Vec(0, GRUB_SIZE / 2));
    while (this.launched.length < BLOBS) {
      const launch = this.start + this.launched.length * BLOB_EVERY_SECONDS;
      if (!reached(now, launch)) {
        break;
      }
      this.launched.push(launchSpit(launch, mouth, target));
    }
    return {
      ...rest("spit"),
      hazards: spitHazards(this.launched, now, this.blobs),
    };
  }

  /** Starts stage at the clock time start, with nothing left of its last round. */
  private enter(stage: GrubStage, start: number): void {
    this.stage = stage;
    this.start = start;
    if (stage === "roll_wind_up") {
      this.dir = undefined;
    } else if (stage === "roll") {
      this.covered = 0;
    } else if (stage === "spit") {
      this.launched = [];
    }
  }
}

/** The action of a Grub that stands still and hurts nothing. */
function rest(stage: GrubStage): GrubAction {
  return { stage, move: new Vec(0, 0), hazards: [] };
}

/** The sprite box of a Grub at pos: the middle of its bottom edge is pos. */
function grubBox(pos: Vec): Rect {
  return new Rect(
    new Vec(pos.x - GRUB_SIZE / 2, pos.y - GRUB_SIZE),
    new Vec(pos.x + GRUB_SIZE / 2, pos.y),
  );
}
