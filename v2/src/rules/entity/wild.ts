import { type Rect, Vec } from "../geom/geom";
import type { Rng } from "../random";
import { feetBox, type Walls } from "./body";
import { type Facing, toward } from "./facing";

/** How long a wild critter's hop lasts, in seconds. */
export const HOP_TIME = 0.35;

/** How high a hop goes, in world units. */
const HOP_HEIGHT = 0.375;

/**
 * The shortest and longest hop a wild critter aims for, in world units. The
 * shortest is long enough that a hop always shows as a move.
 */
const HOP_MIN = 0.25;
const HOP_MAX = 0.75;

/** The shortest and longest a wild critter rests between hops, in seconds. */
const REST_MIN = 0.8;
const REST_MAX = 2.5;

/**
 * How close, feet to feet in world units, the player must come for an idle or
 * landing wild critter to notice them.
 */
export const NOTICE_RADIUS = 2;

/**
 * How far beyond NOTICE_RADIUS the player must go before a noticing critter
 * loses interest, so a player standing near the edge does not make it flicker
 * between noticing and idling.
 */
export const NOTICE_MARGIN = 0.5;

/**
 * What a wild critter is doing: standing still, making one hop in an arc, or
 * standing still and facing the player.
 */
export type WildState = "idle" | "hopping" | "noticing";

/**
 * A wild critter. It stands about and hops around inside its zone, and stops to
 * look at the player when they come close.
 */
export class Wild {
  /** Where the critter's feet touch the ground, in world units. */
  pos: Vec;
  facing: Facing = "down";
  /** The solid scenery that stops the critter's hops; without it nothing does. */
  walls?: Walls;
  /** Whether the critter is of a rare species, which sparkles. */
  rare = false;

  private readonly zone: Rect;
  private readonly rng: Rng;
  private doing: WildState = "idle";
  /** The seconds left of the current rest or hop. */
  private left: number;
  /** World units per second during a hop. */
  private velocity = new Vec(0, 0);

  /**
   * A critter that stands idle at pos, moved inside zone if it is outside, with
   * rng deciding its rests and hops.
   */
  constructor(pos: Vec, zone: Rect, rng: Rng) {
    this.pos = zone.clamp(pos);
    this.zone = zone;
    this.rng = rng;
    this.left = this.restTime();
  }

  /** What the critter is doing. */
  state(): WildState {
    return this.doing;
  }

  /** The box the critter collides with, its bottom centre at pos. */
  box(): Rect {
    return feetBox(this.pos);
  }

  /** Whether the critter has noticed the player and stands still facing them. */
  noticing(): boolean {
    return this.doing === "noticing";
  }

  /** How high above the ground the critter is, in world units. */
  hopHeight(): number {
    if (this.doing !== "hopping") {
      return 0;
    }
    return HOP_HEIGHT * Math.sin(Math.PI * (1 - this.left / HOP_TIME));
  }

  /**
   * Moves the critter on by dt seconds, with the player's feet at playerPos. An
   * idle critter, or one landing a hop, notices a player within NOTICE_RADIUS;
   * a hop in the air is always finished first. A noticing critter keeps facing
   * the player and goes back to resting once they are further away than
   * NOTICE_RADIUS plus NOTICE_MARGIN.
   */
  update(dt: number, playerPos: Vec): void {
    switch (this.doing) {
      case "idle":
        if (this.noticesPlayer(playerPos)) {
          return;
        }
        this.left -= dt;
        if (this.left <= 0) {
          this.hop();
        }
        return;
      case "hopping":
        this.move(this.velocity.scale(Math.min(dt, this.left)));
        this.left -= dt;
        if (this.left <= 0 && !this.noticesPlayer(playerPos)) {
          this.rest();
        }
        return;
      case "noticing": {
        const toPlayer = playerPos.sub(this.pos);
        if (toPlayer.len() > NOTICE_RADIUS + NOTICE_MARGIN) {
          this.rest();
          return;
        }
        this.facing = toward(this.facing, toPlayer);
      }
    }
  }

  /**
   * Stops the critter and turns it to the player when they are within
   * NOTICE_RADIUS, and returns whether they are.
   */
  private noticesPlayer(playerPos: Vec): boolean {
    const toPlayer = playerPos.sub(this.pos);
    if (toPlayer.len() > NOTICE_RADIUS) {
      return false;
    }
    this.doing = "noticing";
    this.facing = toward(this.facing, toPlayer);
    return true;
  }

  /** Starts standing still for a random while. */
  private rest(): void {
    this.doing = "idle";
    this.left = this.restTime();
  }

  private restTime(): number {
    return REST_MIN + this.rng() * (REST_MAX - REST_MIN);
  }

  /**
   * Starts a hop in a random direction. A landing point outside the zone is
   * pulled back to its edge; walls stop the hop as it moves.
   */
  private hop(): void {
    const angle = this.rng() * 2 * Math.PI;
    const distance = HOP_MIN + this.rng() * (HOP_MAX - HOP_MIN);
    const aim = new Vec(Math.cos(angle), Math.sin(angle));
    const landing = this.zone.clamp(this.pos.add(aim.scale(distance)));

    this.doing = "hopping";
    this.left = HOP_TIME;
    this.velocity = landing.sub(this.pos).scale(1 / HOP_TIME);
    this.facing = toward(this.facing, aim);
  }

  /** Shifts the critter by delta, kept inside its zone and out of walls. */
  private move(delta: Vec): void {
    const intended = this.zone.clamp(this.pos.add(delta)).sub(this.pos);
    const moved = this.walls?.slide(this.box(), intended) ?? intended;
    this.pos = this.zone.clamp(this.pos.add(moved));
  }
}
