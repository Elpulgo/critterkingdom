import { feetBox } from "../entity/body";
import { Rect, Vec } from "../geom/geom";
import type { Grid } from "./collision";
import { isSolidPiece, type PuzzlePiece } from "./puzzle";
import type { GameMap } from "./tilemap";

/**
 * Where a character's feet may go on a map, in world units: with its feet in
 * this area, its whole feet box lies inside the map.
 */
export function walkableArea(map: Pick<GameMap, "cols" | "rows">): Rect {
  const feet = feetBox(new Vec(0, 0));
  return new Rect(
    new Vec(-feet.min.x, -feet.min.y),
    new Vec(map.cols - feet.max.x, map.rows - feet.max.y),
  );
}

/**
 * The walls of a map as play starts: a copy of its collision grid in which every
 * cell of a solid puzzle piece is blocked too, such as a closed door or water
 * that the critter cannot wade yet. Unblocking a piece's cells opens them again,
 * except where the map itself has a wall.
 */
export function standingWalls(
  map: Pick<GameMap, "collision" | "puzzles">,
): Grid {
  const walls = map.collision.clone();
  for (const piece of map.puzzles) {
    if (isSolidPiece(piece.kind)) {
      blockPiece(walls, piece, true);
    }
  }
  return walls;
}

/** Blocks or unblocks every cell of a puzzle piece in the walls. */
export function blockPiece(
  walls: Grid,
  { min, max }: Pick<PuzzlePiece, "min" | "max">,
  on: boolean,
): void {
  const cells = new Rect(
    new Vec(min.col, min.row),
    new Vec(max.col + 1, max.row + 1),
  );
  walls.setBlocked(cells, on);
}
