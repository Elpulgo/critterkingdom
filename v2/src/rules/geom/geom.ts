/** A point or a direction in pixels. Y grows downwards, as on screen. */
export class Vec {
  readonly x: number;
  readonly y: number;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  add(o: Vec): Vec {
    return new Vec(this.x + o.x, this.y + o.y);
  }

  sub(o: Vec): Vec {
    return new Vec(this.x - o.x, this.y - o.y);
  }

  scale(s: number): Vec {
    return new Vec(this.x * s, this.y * s);
  }

  len(): number {
    return Math.hypot(this.x, this.y);
  }

  isZero(): boolean {
    return this.x === 0 && this.y === 0;
  }

  /** The vector scaled to length 1, or the zero vector when it is zero. */
  normalized(): Vec {
    const len = this.len();
    return len === 0 ? new Vec(0, 0) : new Vec(this.x / len, this.y / len);
  }

  /** The vector shortened to at most length max. */
  clampLen(max: number): Vec {
    return this.len() <= max ? this : this.normalized().scale(max);
  }
}

/** An axis-aligned rectangle from min to max. */
export class Rect {
  readonly min: Vec;
  readonly max: Vec;

  constructor(min: Vec, max: Vec) {
    this.min = min;
    this.max = max;
  }

  /** The rectangle shrunk by d on every side. */
  inset(d: number): Rect {
    return new Rect(
      new Vec(this.min.x + d, this.min.y + d),
      new Vec(this.max.x - d, this.max.y - d),
    );
  }

  /** Whether p is inside the rectangle, edges included. */
  contains(p: Vec): boolean {
    return (
      p.x >= this.min.x &&
      p.x <= this.max.x &&
      p.y >= this.min.y &&
      p.y <= this.max.y
    );
  }

  /** Whether the rectangles share more than an edge. */
  overlaps(o: Rect): boolean {
    return (
      this.min.x < o.max.x &&
      o.min.x < this.max.x &&
      this.min.y < o.max.y &&
      o.min.y < this.max.y
    );
  }

  /** The point inside the rectangle, edges included, that is closest to p. */
  clamp(p: Vec): Vec {
    return new Vec(
      Math.max(this.min.x, Math.min(p.x, this.max.x)),
      Math.max(this.min.y, Math.min(p.y, this.max.y)),
    );
  }
}
