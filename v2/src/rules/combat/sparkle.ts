import { Rect, Vec } from "../geom/geom";
import type { Grid } from "../world/collision";
import { cellAt } from "../world/route";

/** How fast a sparkle flies, in world units per second. */
const SPARKLE_SPEED = 5.625;

/** How far a sparkle flies before it fades, in world units. */
const SPARKLE_RANGE = 6;

/** The width and height of the box a sparkle hits with, in world units. */
const SPARKLE_SIZE = 0.625;

/**
 * The longest step a sparkle takes at once, in world units: too short to pass
 * over a hurt-box or to jump across a wall. Only the corner of a solid cell can
 * be cut.
 */
const MAX_STEP = SPARKLE_SIZE / 2;

/** Absorbs the rounding of summed steps, so that a sparkle fades on its tick. */
const RANGE_SLACK = 1e-9;

/**
 * A sparkle in flight, shot by a swing of a weapon that shoots. It flies in a
 * straight line until it has flown its range, meets a wall or the edge of the
 * map, or touches a target, and then it is done.
 */
export class SparkleShot {
  /** The middle of the sparkle; once it is done, where it ended. */
  private pos: Vec;
  private readonly dir: Vec;
  /** How far it has flown, in world units. */
  private flown = 0;
  private ended = false;

  /** A sparkle that starts at origin and flies along the unit vector dir. */
  constructor(origin: Vec, dir: Vec) {
    this.pos = origin;
    this.dir = dir;
  }

  /** The box that the sparkle hits with, centred on it. */
  box(): Rect {
    const half = new Vec(SPARKLE_SIZE / 2, SPARKLE_SIZE / 2);
    return new Rect(this.pos.sub(half), this.pos.add(half));
  }

  /** Whether the flight is over. */
  get done(): boolean {
    return this.ended;
  }

  /**
   * Flies on for dtSeconds; a sparkle that is done stays where it is. It calls
   * touch with its box before it moves and after every short step. When touch
   * returns true, the sparkle has touched a target and is done; landing the hit
   * is up to touch. It is also done where it stands when its next step would
   * take its middle into a solid cell of walls or out of bounds, the map.
   */
  fly(
    dtSeconds: number,
    walls: Grid,
    bounds: Rect,
    touch: (box: Rect) => boolean,
  ): void {
    if (this.ended) {
      return;
    }
    if (touch(this.box())) {
      this.ended = true;
      return;
    }
    let left = Math.min(SPARKLE_SPEED * dtSeconds, SPARKLE_RANGE - this.flown);
    while (left > 0) {
      const step = Math.min(left, MAX_STEP);
      left -= step;
      const next = this.pos.add(this.dir.scale(step));
      if (!bounds.contains(next) || solidAt(walls, next)) {
        this.ended = true;
        return;
      }
      this.pos = next;
      this.flown += step;
      if (touch(this.box())) {
        this.ended = true;
        return;
      }
    }
    this.ended = this.flown >= SPARKLE_RANGE - RANGE_SLACK;
  }
}

function solidAt(walls: Grid, p: Vec): boolean {
  const { col, row } = cellAt(walls, p);
  return walls.solid(col, row);
}
