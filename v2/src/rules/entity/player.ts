import type { Rect, Vec } from "../geom/geom";
import { feetBox, type Walls } from "./body";
import { type Facing, toward } from "./facing";

/** The critter's brisk walk in world units per second. There is no run button. */
export const WALK_SPEED = 4.5;

/**
 * The part of a step that walls must leave over for the critter to keep walking
 * its route.
 */
const LEAST_PROGRESS = 0.1;

/** The critter the child plays. */
export class Player {
  /** Where the critter's feet touch the ground, in world units. */
  pos: Vec;
  facing: Facing = "down";
  /** The solid scenery that stops the critter; without it nothing does. */
  walls?: Walls;

  /** The points still to walk to, in order; empty when it is not walking. */
  private route: Vec[] = [];
  private hasMoved = false;

  constructor(pos: Vec) {
    this.pos = pos;
  }

  /** The box the critter collides with, its bottom centre at pos. */
  box(): Rect {
    return feetBox(this.pos);
  }

  /** Makes the critter walk in a straight line to target and stop there. */
  walkTo(target: Vec): void {
    this.walkAlong([target]);
  }

  /**
   * Makes the critter walk in a straight line to each point in turn and stop on
   * the last. An empty route stops the walk.
   */
  walkAlong(points: readonly Vec[]): void {
    this.route = [...points];
  }

  /**
   * Moves the last point of the route to target and keeps the points before it,
   * as when a held pointer moves within the spot it points at. Does nothing
   * when the critter is not walking.
   */
  retarget(target: Vec): void {
    if (this.route.length > 0) {
      this.route[this.route.length - 1] = target;
    }
  }

  /**
   * Puts the critter's feet at pos, as when it arrives on another map. That
   * stops any walk, since its target belongs to the map the critter left; the
   * facing is kept.
   */
  place(pos: Vec): void {
    this.pos = pos;
    this.route = [];
  }

  /** The last point of the route, or undefined when it is not walking to one. */
  target(): Vec | undefined {
    return this.route.at(-1);
  }

  /** Whether the critter moved during the last update. */
  moved(): boolean {
    return this.hasMoved;
  }

  /**
   * Moves the critter for dt seconds. A non-zero dir walks that way and drops
   * the whole route. A walk heads for the next point of the route and, once
   * there, goes on to the one after it from the next update; a step that walls
   * block almost entirely drops the whole route. The feet never leave area, and
   * a route point outside it is walked to the nearest point inside.
   */
  update(dt: number, dir: Vec, area: Rect): void {
    if (!dir.isZero()) {
      this.route = [];
    }
    const aim = dir.isZero()
      ? this.stepAlongRoute(WALK_SPEED * dt, area)
      : this.pos.add(dir.scale(WALK_SPEED * dt));

    // The critter faces the way it tries to go, even when the edge of the area
    // stops it, so pushing against a hedge still turns it.
    this.facing = toward(this.facing, aim.sub(this.pos));

    let next = area.clamp(aim);
    const intended = next.sub(this.pos).len();
    if (this.walls) {
      next = this.pos.add(this.walls.slide(this.box(), next.sub(this.pos)));
    }
    const walked = next.sub(this.pos);
    if (walked.len() < LEAST_PROGRESS * intended) {
      this.route = [];
    }
    this.hasMoved = !walked.isZero();
    this.pos = next;
  }

  /**
   * Where a step of at most length step takes the critter on its route: towards
   * the next point, or onto it, which takes the point off the route.
   */
  private stepAlongRoute(step: number, area: Rect): Vec {
    if (this.route.length === 0) {
      return this.pos;
    }
    const target = area.clamp(this.route[0]);
    const way = target.sub(this.pos);
    const distance = way.len();
    if (distance > step) {
      return this.pos.add(way.scale(step / distance));
    }
    this.route.shift();
    return target;
  }
}
