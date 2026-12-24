import { Rect, Vec } from "../geom/geom";
import { hurtBox } from "./boxes";
import type { Preset } from "./enemies";
import { reached } from "./health";
import type { Clock } from "./health";
import { spitHazards } from "./spit";
import type { SpitKind, SpitProjectile } from "./spit";

/** The width and height of the Bristlecone's sprite box, in world units. */
export const BRISTLECONE_SIZE = 3;

/** How many stars the Bristlecone starts with; each hit while it is dizzy takes one. */
export const BRISTLECONE_STARS = 5;

/** How many petals the rolling Bristlecone or one of its pinecones takes. */
export const BRISTLECONE_DAMAGE = 1;

/**
 * How near the critter must come before the Bristlecone starts its script, in
 * world units. Once started, the script loops.
 */
const NOTICE_RANGE = 6;

/** How long the Bristlecone shakes its branches before a roll. */
const ROLL_WIND_UP_SECONDS = 1;

/** How fast the Bristlecone rolls, in world units per second. */
const ROLL_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 5,
  "little-explorer": 3.125,
};

/** The longest a roll lasts when no wall stops it first. */
const ROLL_MAX_SECONDS = 1.5;

/** How many pinecones the end of one roll sheds. */
const PINECONES = 3;

/** The angle between the outer two pinecones, in radians. */
const PINECONE_SPREAD = Math.PI / 3;

/** How fast a pinecone flies, in world units per second. */
const PINECONE_SPEED: Readonly<Record<Preset, number>> = {
  explorer: 2.8125,
  "little-explorer": 1.875,
};

/**
 * How long the pinecones fly before they vanish, which is also how long the
 * shed lasts. It is the same on every preset.
 */
const SHED_SECONDS = 1;

/** The width and height of the box a pinecone hurts with, in world units. */
const PINECONE_SIZE = 0.875;

/** How long the Bristlecone is dizzy after a shed. */
const DIZZY_SECONDS = 3;

/**
 * Where the Bristlecone is in its script. After idle the stages loop in this
 * order:
 *
 * - idle: waits in place until the critter comes near
 * - roll_wind_up: the wind-up before a roll; nothing hurts
 * - roll: rolls in a straight line; its body hurts
 * - shed: throws pinecones when the roll ends or bumps a wall; only they hurt
 * - dizzy: the pause after a shed, the only stage in which it can be hit
 */
export type BristleconeStage =
  "idle" | "roll_wind_up" | "roll" | "shed" | "dizzy";

/** What the Bristlecone does during one step. */
export interface BristleconeAction {
  readonly stage: BristleconeStage;
  /** How far the Bristlecone wants to move in this step; only a roll moves it. */
  readonly move: Vec;
  /** The boxes that hurt the critter in this step. */
  readonly hazards: readonly Rect[];
}

/** The Bristlecone's phase script, with v1's stages and times. */
export class BristleconeScript {
  private readonly clock: Clock;
  private readonly rollSpeed: number;
  private readonly pinecones: SpitKind;

  private stage: BristleconeStage = "idle";
  /** The clock time at which the stage began. */
  private start = 0;
  /** The unit direction of the roll; undefined until it is picked. */
  private dir?: Vec;
  /** How far the roll has come, in world units. */
  private covered = 0;
  /** The pinecones of the shed; undefined until they are thrown. */
  private thrown?: readonly SpitProjectile[];

  /** On Little Explorer the roll and the pinecones are slower, no stage is longer. */
  constructor(clock: Clock, preset: Preset) {
    this.clock = clock;
    this.rollSpeed = ROLL_SPEED[preset];
    this.pinecones = {
      speed: PINECONE_SPEED[preset],
      size: PINECONE_SIZE,
      flightSeconds: SHED_SECONDS,
    };
  }

  /**
   * Moves the script on to the clock's time and returns what the Bristlecone at
   * self does in this step about the critter at target. Both are the points
   * where the feet touch the ground, in world units.
   *
   * Each stage begins at the exact time the one before it ended, so the script
   * plays the same however the steps fall. The line of a roll is picked in the
   * first step of its wind-up and never changes. The step in which a roll ends
   * is still a roll. A shed throws all its pinecones at once, from where the
   * Bristlecone stands in the first step of the shed.
   */
  step(self: Vec, target: Vec): BristleconeAction {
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
        case "shed": {
          const end = this.start + SHED_SECONDS;
          if (!reached(now, end)) {
            return this.shed(self, now);
          }
          this.enter("dizzy", end);
          break;
        }
        case "dizzy": {
          const end = this.start + DIZZY_SECONDS;
          if (!reached(now, end)) {
            return rest("dizzy");
          }
          this.enter("roll_wind_up", end);
          break;
        }
      }
    }
  }

  /**
   * Tells the script that a wall or the map's edge cut the move of the last
   * step short, and returns what the Bristlecone does for the rest of that
   * step. A roll stops there and the shed starts now; when that step ended the
   * roll already, the shed keeps its start. The pinecones come with the next
   * step.
   */
  blocked(): BristleconeAction {
    if (this.stage === "roll") {
      this.enter("shed", this.clock());
    }
    return rest(this.stage);
  }

  /** Whether the Bristlecone can be hit now: only while it is dizzy. */
  vulnerable(): boolean {
    return this.stage === "dizzy";
  }

  /**
   * Ends the dizziness early, as a hit that lands does: the wind-up of the roll
   * starts now and lasts its full time. Does nothing in any other stage.
   */
  wake(): void {
    if (this.stage === "dizzy") {
      this.enter("roll_wind_up", this.clock());
    }
  }

  private roll(self: Vec, now: number): BristleconeAction {
    const end = this.start + ROLL_MAX_SECONDS;
    const ended = reached(now, end);
    const total =
      this.rollSpeed * (ended ? ROLL_MAX_SECONDS : now - this.start);
    const move = (this.dir ?? new Vec(0, 0)).scale(total - this.covered);
    this.covered = total;
    if (ended) {
      this.enter("shed", end);
    }
    return { stage: "roll", move, hazards: [hurtBox(bristleconeBox(self))] };
  }

  private shed(self: Vec, now: number): BristleconeAction {
    this.thrown ??= shedPinecones(this.start, self, this.dir ?? new Vec(0, 0));
    return {
      ...rest("shed"),
      hazards: spitHazards(this.thrown, now, this.pinecones),
    };
  }

  /** Starts stage at the clock time start, with nothing left of its last round. */
  private enter(stage: BristleconeStage, start: number): void {
    this.stage = stage;
    this.start = start;
    if (stage === "roll_wind_up") {
      this.dir = undefined;
    } else if (stage === "roll") {
      this.covered = 0;
    } else if (stage === "shed") {
      this.thrown = undefined;
    }
  }
}

/**
 * The pinecones that a Bristlecone at self throws at the clock time launch
 * after a roll along rollDir. They leave the middle of its sprite box, fanned
 * evenly around the way it came from, and so away from a wall it bumped.
 */
function shedPinecones(
  launch: number,
  self: Vec,
  rollDir: Vec,
): SpitProjectile[] {
  const from = self.sub(new Vec(0, BRISTLECONE_SIZE / 2));
  const back = Math.atan2(-rollDir.y, -rollDir.x);
  return Array.from({ length: PINECONES }, (_, i) => {
    const angle = back + PINECONE_SPREAD * (i / (PINECONES - 1) - 0.5);
    return { launch, from, dir: new Vec(Math.cos(angle), Math.sin(angle)) };
  });
}

/** The action of a Bristlecone that stands still and hurts nothing. */
function rest(stage: BristleconeStage): BristleconeAction {
  return { stage, move: new Vec(0, 0), hazards: [] };
}

/** The sprite box of a Bristlecone at pos: the middle of its bottom edge is pos. */
function bristleconeBox(pos: Vec): Rect {
  return new Rect(
    new Vec(pos.x - BRISTLECONE_SIZE / 2, pos.y - BRISTLECONE_SIZE),
    new Vec(pos.x + BRISTLECONE_SIZE / 2, pos.y),
  );
}
