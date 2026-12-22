import { type Rect, Vec } from "../geom/geom";
import type { Rng } from "../random";
import { feetBox, type Walls } from "./body";
import { type Facing, facingAlong, toward } from "./facing";
import { WALK_SPEED } from "./player";

/**
 * How fast a villager strolls, in world units per second: a third of the
 * critter's walk.
 */
export const NPC_WALK_SPEED = WALK_SPEED / 3;

/**
 * How close, feet to feet in world units, the critter must come for a villager
 * to stop and face it. It is more than the interaction reach, so a villager has
 * turned before the critter can talk to it.
 */
export const NPC_NOTICE_RANGE = 2.5;

/** The shortest and longest a villager rests between walks, in seconds. */
const REST_MIN = 1;
const REST_MAX = 3;

/** The part of a step that walls must leave over for a villager to walk on. */
const LEAST_PROGRESS = 0.1;

/**
 * A villager. It rests for a while, walks to a random spot inside its wander
 * area, and rests again. While the critter is close it stands still and faces
 * it.
 */
export class Npc {
  /** Names the villager, as in the map's npc object. */
  readonly id: string;
  /** Where the villager's feet touch the ground, in world units. */
  pos: Vec;
  facing: Facing = "down";
  /** The solid scenery that stops the villager; without it nothing does. */
  walls?: Walls;

  private readonly area: Rect;
  private readonly rng: Rng;
  /** The seconds left of the current rest. */
  private restFor: number;
  /** The spot it walks to; undefined while it rests. */
  private target?: Vec;
  /** Whether the critter was close at the last update. */
  private noticed = false;

  /**
   * A villager that stands at pos and wanders inside area, with rng making its
   * choices. An area without a size makes a villager that stands still.
   */
  constructor(id: string, pos: Vec, area: Rect, rng: Rng) {
    this.id = id;
    this.pos = pos;
    this.area = area;
    this.rng = rng;
    this.restFor = this.restTime();
  }

  /** The box the villager collides with, its bottom centre at pos. */
  box(): Rect {
    return feetBox(this.pos);
  }

  /**
   * Moves the villager for dt seconds, with the critter's feet at playerPos.
   * Within NPC_NOTICE_RANGE it stops and faces the critter; once the critter
   * leaves, it rests and then wanders on.
   */
  update(dt: number, playerPos: Vec): void {
    const toPlayer = playerPos.sub(this.pos);
    if (toPlayer.len() <= NPC_NOTICE_RANGE) {
      this.noticed = true;
      if (!toPlayer.isZero()) {
        this.facing = facingAlong(toPlayer);
      }
      return;
    }
    if (this.noticed) {
      this.noticed = false;
      this.rest();
    }

    if (!this.target) {
      this.restFor -= dt;
      if (this.restFor > 0 || !this.canWander()) {
        return;
      }
      this.target = this.randomSpot();
    }
    this.walkTowards(this.target, NPC_WALK_SPEED * dt);
  }

  /**
   * Takes a step of at most length step towards target. The walk ends in a rest
   * on the target, or when walls block the step almost entirely.
   */
  private walkTowards(target: Vec, step: number): void {
    const way = target.sub(this.pos);
    const distance = way.len();
    const arrived = distance <= step;
    const aim = arrived ? target : this.pos.add(way.scale(step / distance));

    // Both ends of the walk are inside the area, so the clamp only guards
    // against rounding. Sliding along a wall shortens the step on each axis, so
    // that keeps the feet inside too.
    const intended = this.area.clamp(aim).sub(this.pos);
    this.facing = toward(this.facing, intended);
    const walked = this.walls?.slide(this.box(), intended) ?? intended;
    this.pos = this.pos.add(walked);

    if (arrived || walked.len() < LEAST_PROGRESS * intended.len()) {
      this.rest();
    }
  }

  /** Whether the area leaves the villager room to walk. */
  private canWander(): boolean {
    const { min, max } = this.area;
    return max.x > min.x || max.y > min.y;
  }

  private randomSpot(): Vec {
    const { min, max } = this.area;
    return new Vec(
      min.x + this.rng() * (max.x - min.x),
      min.y + this.rng() * (max.y - min.y),
    );
  }

  /** Ends any walk and starts a rest. */
  private rest(): void {
    this.target = undefined;
    this.restFor = this.restTime();
  }

  private restTime(): number {
    return REST_MIN + this.rng() * (REST_MAX - REST_MIN);
  }
}
