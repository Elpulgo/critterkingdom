import type { Drop } from "../combat/drops";
import { Vec } from "../geom/geom";
import type { Rng } from "../random";
import type { Grid } from "./collision";
import type { PuzzlePiece } from "./puzzle";
import { blockPiece } from "./walls";

/** The pots of one map while it is open: each stands until it is lifted. */
export interface Pots {
  /** The pots that still stand, in the order of the map. */
  standing(): PuzzlePiece[];
  /**
   * Lifts the pot with this object id, which opens its cell in the walls, and
   * returns what it leaves behind, as liftPot does: "" for nothing. Returns
   * undefined, and changes nothing, for a pot that was lifted before and for an
   * id that is no pot.
   */
  lift(objectId: number): string | undefined;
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
  const standing = new Map(
    pieces
      .filter(({ kind }) => kind === "pot")
      .map((pot) => [pot.objectId, pot]),
  );
  return {
    standing: () => [...standing.values()],
    lift(objectId) {
      const pot = standing.get(objectId);
      if (!pot) {
        return undefined;
      }
      standing.delete(objectId);
      blockPiece(walls, pot, false);
      return liftPot(pot, drops, rng);
    },
  };
}
