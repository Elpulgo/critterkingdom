import { Vec } from "../geom/geom";

/**
 * A burst of particles: the pop where a hit lands, the poof of a defeated
 * enemy, the sparkle where the critter gets something or its companion cheers, and
 * the hearts where it makes a friend or pets its companion.
 */
export type BurstKind = "pop" | "poof" | "sparkle" | "hearts";

/** What a particle looks like. */
export type ParticleKind = "dot" | "flower" | "heart" | "sparkle";

/** One particle of a burst as it is now. */
export interface Particle {
  readonly kind: ParticleKind;
  /** Where it is, in world units; up is towards a smaller y, as on screen. */
  readonly pos: Vec;
  /** How opaque it is, from 1 at the start of its burst to 0 at the end. */
  readonly alpha: number;
}

/** The puff of cloud in the middle of a poof as it is now. */
export type Cloud = Omit<Particle, "kind">;

/** The way of one particle, relative to where its burst is, in world units. */
interface Path {
  readonly kind: ParticleKind;
  readonly from: Vec;
  readonly travel: Vec;
}

interface Shape {
  readonly lifeSeconds: number;
  readonly paths: readonly Path[];
}

const RIGHT = 0;
const UP = -Math.PI / 2;

const SHAPES: Readonly<Record<BurstKind, Shape>> = {
  pop: {
    lifeSeconds: 0.2,
    paths: ring(["dot", "dot", "dot", "dot", "dot", "dot"], 0.5, RIGHT),
  },
  poof: {
    lifeSeconds: 0.6,
    paths: ring(
      [
        "flower",
        "heart",
        "flower",
        "heart",
        "flower",
        "heart",
        "flower",
        "heart",
      ],
      0.875,
      RIGHT,
    ),
  },
  sparkle: {
    lifeSeconds: 0.5,
    paths: ring(
      ["sparkle", "sparkle", "sparkle", "sparkle", "sparkle", "sparkle"],
      0.75,
      UP,
    ),
  },
  hearts: {
    lifeSeconds: 0.8,
    paths: [-0.375, 0, 0.375].map((x) => ({
      kind: "heart",
      from: new Vec(x, 0),
      travel: new Vec(0, -1),
    })),
  },
};

/**
 * Particles that fly distance out from the middle at evenly spaced angles,
 * clockwise from the angle start in radians.
 */
function ring(
  kinds: readonly ParticleKind[],
  distance: number,
  start: number,
): Path[] {
  return kinds.map((kind, i) => {
    const angle = start + (2 * Math.PI * i) / kinds.length;
    const dir = new Vec(Math.cos(angle), Math.sin(angle));
    return { kind, from: new Vec(0, 0), travel: dir.scale(distance) };
  });
}

interface Burst {
  readonly kind: BurstKind;
  readonly shape: Shape;
  readonly pos: Vec;
  ageSeconds: number;
}

/**
 * The bursts of particles under way. Only the time given to update moves them,
 * so the same hits always look the same.
 */
export class Effects {
  private bursts: Burst[] = [];

  /** Starts a burst at pos. */
  add(kind: BurstKind, pos: Vec): void {
    this.bursts.push({ kind, shape: SHAPES[kind], pos, ageSeconds: 0 });
  }

  /** Ages every burst and drops each that has outlived its life. */
  update(dtSeconds: number): void {
    for (const burst of this.bursts) {
      burst.ageSeconds += dtSeconds;
    }
    this.bursts = this.bursts.filter(
      ({ shape, ageSeconds }) => ageSeconds <= shape.lifeSeconds,
    );
  }

  /** Drops every burst. */
  reset(): void {
    this.bursts = [];
  }

  /**
   * The particles of every burst, the oldest burst first. They fade evenly and
   * slow down on their way, to rest as their burst ends.
   */
  particles(): Particle[] {
    return this.bursts.flatMap(({ shape, pos, ageSeconds }) => {
      const alpha = opacity(shape, ageSeconds);
      const spread = 1 - alpha * alpha;
      return shape.paths.map(({ kind, from, travel }) => ({
        kind,
        pos: pos.add(from).add(travel.scale(spread)),
        alpha,
      }));
    });
  }

  /**
   * The cloud of every poof, the oldest first. It stays where the poof is and
   * fades with its particles.
   */
  clouds(): Cloud[] {
    return this.bursts
      .filter(({ kind }) => kind === "poof")
      .map(({ shape, pos, ageSeconds }) => ({
        pos,
        alpha: opacity(shape, ageSeconds),
      }));
  }
}

/** How opaque a burst of this age is, from 1 at its start to 0 at its end. */
function opacity({ lifeSeconds }: Shape, ageSeconds: number): number {
  return 1 - ageSeconds / lifeSeconds;
}
