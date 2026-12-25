import type { Drop } from "../combat/drops";
import { dir, type Facing } from "../entity/facing";
import { Vec } from "../geom/geom";
import type { Rng } from "../random";
import type { Grid } from "./collision";
import type { PuzzlePiece } from "./puzzle";
import { blockPiece } from "./walls";

/** How fast a thrown pot flies, in world units per second. */
const THROW_SPEED = 10;

/** How far a thrown pot flies before it breaks, in world units. */
const THROW_RANGE = 2.5;

/** The longest step a pot flies at once: too short to jump over a solid cell. */
const MAX_STEP = 0.5;

/** Absorbs the rounding of summed steps, so that a pot breaks on its tick. */
const RANGE_SLACK = 1e-9;

/**
 * A thrown pot in the air. It flies in a straight line and sinks evenly to the
 * ground, where it would land after its whole range.
 */
export class ThrownPot {
  private readonly from: Vec;
  private readonly way: Vec;
  private distance = 0;

  /** A pot that the critter with its feet at from throws the way it faces. */
  constructor(from: Vec, facing: Facing) {
    this.from = from;
    this.way = dir(facing);
  }

  /** How far it has flown, in world units. */
  get flown(): number {
    return this.distance;
  }

  /**
   * Where it is once it has flown this far: the point of the floor plan below it,
   * and its height, from 1 for as high as it was carried to 0 for the ground.
   */
  at(flown: number): { readonly pos: Vec; readonly height: number } {
    return {
      pos: this.from.add(this.way.scale(flown)),
      height: 1 - flown / THROW_RANGE,
    };
  }

  /**
   * Flies on for dtSeconds and returns whether it is still whole. It breaks when it
   * has flown its range, or would enter a solid cell of walls or leave the map.
   */
  fly(dtSeconds: number, walls: Grid): boolean {
    let left = Math.min(THROW_SPEED * dtSeconds, THROW_RANGE - this.distance);
    while (left > 0) {
      const step = Math.min(left, MAX_STEP);
      left -= step;
      this.distance += step;
      const { x, y } = this.at(this.distance).pos;
      // On the line between two rows it is in the upper one, like the feet that it
      // was thrown from: right above a wall it flies along the wall.
      if (!walls.open(Math.floor(x), Math.ceil(y) - 1)) {
        return false;
      }
    }
    return this.distance < THROW_RANGE - RANGE_SLACK;
  }
}

/**
 * The pots of one map while it is open: each stands until the critter lifts it,
 * which then carries it until it throws it.
 */
export interface Pots {
  /** The pots that stand now, in the order of the map. */
  standing(): PuzzlePiece[];
  /**
   * Lifts the pot with this object id, which opens its cell in the walls, and
   * returns what it leaves behind, as liftPot does: "" for nothing. The critter
   * carries the pot from then on. Returns undefined, and changes nothing, for a pot
   * that does not stand, for an id that is no pot, and while the critter carries
   * another pot.
   */
  lift(objectId: number): string | undefined;
  /** The object id of the pot that the critter carries, if it carries one. */
  carried(): number | undefined;
  /**
   * Throws the carried pot from the critter's feet at from, the way it faces, and
   * returns whether there was one. A pot that is still in the air is gone then.
   */
  throwCarried(from: Vec, facing: Facing): boolean;
  /** The thrown pot, until it breaks. */
  thrown(): ThrownPot | undefined;
  /** Lets the thrown pot fly on for dtSeconds. Once broken it is gone. */
  fly(dtSeconds: number): void;
  /**
   * Makes every pot stand on its own cell again, which closes the cell in the
   * walls, also the one that was carried or in the air. A pot that is lifted after
   * that leaves something again.
   */
  standAgain(): void;
}

export interface PotsOptions {
  /** The walls the critter walks against, as standingWalls gives them. */
  readonly walls: Grid;
  /** The drop table of the pots without holds, from pots.json. */
  readonly drops: readonly Drop[];
  /** Rolls that table. */
  readonly rng: Rng;
}

/**
 * What a pot leaves behind when it is lifted: "heart", the id of an item, or ""
 * for nothing. A pot that holds something leaves exactly that and rolls nothing.
 * Any other pot rolls the entries of the drop table in order, and leaves the
 * first one that hits.
 */
export function liftPot(
  { holds }: Pick<PuzzlePiece, "holds">,
  drops: readonly Drop[],
  rng: Rng,
): string {
  return holds || (drops.find(({ chance }) => rng() < chance)?.item ?? "");
}

/** Everything that liftPot can leave of this pot, each once, except nothing. */
export function potContents(
  { holds }: Pick<PuzzlePiece, "holds">,
  drops: readonly Drop[],
): string[] {
  return holds ? [holds] : [...new Set(drops.map(({ item }) => item))];
}

/** The middle of the pot's cell, where what it leaves lies. */
export function potCentre({ min }: Pick<PuzzlePiece, "min">): Vec {
  return new Vec(min.col + 0.5, min.row + 0.5);
}

/** The pots among the puzzle pieces of a map, all of them standing. */
export function createPots(
  pieces: readonly PuzzlePiece[],
  { walls, drops, rng }: PotsOptions,
): Pots {
  const pots = pieces.filter(({ kind }) => kind === "pot");
  const lifted = new Set<number>();
  let carried: number | undefined;
  let thrown: ThrownPot | undefined;
  const stands = ({ objectId }: PuzzlePiece) => !lifted.has(objectId);
  return {
    standing: () => pots.filter(stands),
    lift(objectId) {
      const pot = pots.find((pot) => pot.objectId === objectId);
      if (!pot || !stands(pot) || carried !== undefined) {
        return undefined;
      }
      lifted.add(objectId);
      carried = objectId;
      blockPiece(walls, pot, false);
      return liftPot(pot, drops, rng);
    },
    carried: () => carried,
    throwCarried(from, facing) {
      if (carried === undefined) {
        return false;
      }
      carried = undefined;
      thrown = new ThrownPot(from, facing);
      return true;
    },
    thrown: () => thrown,
    fly(dtSeconds) {
      if (!thrown?.fly(dtSeconds, walls)) {
        thrown = undefined;
      }
    },
    standAgain() {
      lifted.clear();
      carried = undefined;
      thrown = undefined;
      pots.forEach((pot) => blockPiece(walls, pot, true));
    },
  };
}
