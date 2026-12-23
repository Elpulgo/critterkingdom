import { hurtBox, overlap, swingBox } from "../combat/boxes";
import { Rect, Vec } from "../geom/geom";
import { centreOf } from "../world/markerObject";
import { feetBox, type Walls } from "./body";
import { dir as unitAlong, type Facing, facingAlong, toward } from "./facing";

/** The critter's brisk walk in world units per second. There is no run button. */
export const WALK_SPEED = 4.5;

/**
 * The part of a step that walls must leave over for the critter to keep walking
 * its route.
 */
const LEAST_PROGRESS = 0.1;

/**
 * How long a swing of the stick lasts, in seconds. The critter stands still for
 * all of it.
 */
export const SWING_TIME = 0.25;

/** How far the stick reaches from where a swing starts, in world units. */
export const STICK_LENGTH = 0.875;

/**
 * The width and height of the critter's body that its hurt-box is cut from, in
 * world units, with the middle of its bottom edge at the feet.
 */
const BODY_SIZE = 1;

/**
 * Absorbs the rounding of summed frame times, so that a swing ends on time:
 * fifteen ticks of 1/60 s can add up to a hair under 0.25.
 */
const SWING_SLACK = 1e-9;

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

  /** The seconds the current swing has lasted; undefined when not swinging. */
  private swungFor?: number;
  private swingAlong = new Vec(0, 0);

  constructor(pos: Vec) {
    this.pos = pos;
  }

  /** The box the critter collides with, its bottom centre at pos. */
  box(): Rect {
    return feetBox(this.pos);
  }

  /** The part of the critter that a hazard must touch to hurt it. */
  hurtBox(): Rect {
    const { x, y } = this.pos;
    return hurtBox(
      new Rect(
        new Vec(x - BODY_SIZE / 2, y - BODY_SIZE),
        new Vec(x + BODY_SIZE / 2, y),
      ),
    );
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
   * facing and a swing under way are kept.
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
   * Starts a swing of the stick along dir and turns the critter to face the
   * larger part of dir. A zero dir swings along the current facing. Does nothing
   * and returns false while a swing is already under way.
   */
  swing(dir: Vec): boolean {
    if (this.swinging()) {
      return false;
    }
    if (!dir.isZero()) {
      this.facing = facingAlong(dir);
    }
    this.swingAlong = dir.isZero() ? unitAlong(this.facing) : dir.normalized();
    this.swungFor = 0;
    return true;
  }

  /** Whether a swing is under way. */
  swinging(): boolean {
    return this.swungFor !== undefined;
  }

  /**
   * How far the current swing has got, from 0 at its start to 1 at its end, and
   * 0 when the critter is not swinging.
   */
  swingProgress(): number {
    return Math.min(1, (this.swungFor ?? 0) / SWING_TIME);
  }

  /**
   * The unit vector that the current or last swing goes along, and the zero
   * vector before the first swing.
   */
  swingDir(): Vec {
    return this.swingAlong;
  }

  /** Where a swing starts: the middle of the critter's body. */
  swingOrigin(): Vec {
    return new Vec(this.pos.x, this.pos.y - BODY_SIZE / 2);
  }

  /** What the stick reaches in the current or last swing. */
  swingBox(): Rect {
    return swingBox(this.swingOrigin(), this.swingAlong, STICK_LENGTH);
  }

  /** The way from where a swing starts to the middle of box. */
  aimAt(box: Rect): Vec {
    return centreOf(box).sub(this.swingOrigin());
  }

  /** Whether a swing straight at the middle of box would hit it from here. */
  reaches(box: Rect): boolean {
    const swing = swingBox(this.swingOrigin(), this.aimAt(box), STICK_LENGTH);
    return overlap(swing, box);
  }

  /**
   * Moves the critter for dt seconds. A non-zero dir walks that way and drops
   * the whole route. A walk heads for the next point of the route and, once
   * there, goes on to the one after it from the next update; a step that walls
   * block almost entirely drops the whole route. The feet never leave area, and
   * a route point outside it is walked to the nearest point inside. During a
   * swing the critter stands still: nothing moves or turns it, and it keeps its
   * route for after the swing.
   */
  update(dt: number, dir: Vec, area: Rect): void {
    if (this.swungFor !== undefined) {
      this.swungFor += dt;
      if (this.swungFor >= SWING_TIME - SWING_SLACK) {
        this.swungFor = undefined;
      }
      this.hasMoved = false;
      return;
    }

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
