import { cellsRect } from "./collision";
import { centreOf } from "./markerObject";
import type { ItemSpawn } from "./markers";
import type { PuzzlePiece } from "./puzzle";

/** What a pot holds when it hides a heart, which is no item. */
const HEART = "heart";

/**
 * The items that the pots among the pieces hide, in the same order. Each lies on
 * the middle of its pot's cell, goes by the pot's object id and belongs to no
 * quest. It can only be picked up once the pot is lifted.
 */
export function potItems(pieces: readonly PuzzlePiece[]): ItemSpawn[] {
  return pieces
    .filter(({ holds }) => holds !== "" && holds !== HEART)
    .map(({ objectId, holds, min, max }) => ({
      objectId,
      itemId: holds,
      quest: "",
      pos: centreOf(cellsRect(min, max)),
    }));
}
