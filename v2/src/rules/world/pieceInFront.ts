import type { Facing } from "../entity/facing";
import { pickInteractable } from "../entity/interact";
import type { Vec } from "../geom/geom";
import type { Board } from "./board";
import { cellsRect } from "./collision";
import type { PieceKind, PuzzlePiece } from "./puzzle";

/**
 * The kinds of piece that paw acts on. Of two pieces at the same distance, paw
 * takes the one whose kind comes first.
 */
const PAW_KINDS: readonly PieceKind[] = [
  "push_block",
  "mushroom",
  "pot",
  "door",
  "bramble",
];

/**
 * The puzzle piece that paw acts on for a critter with its feet at pos: a block,
 * a mushroom, a standing pot, a closed key door or a standing bramble, picked by
 * the point of its cells that is nearest to the feet. It is picked whether or not
 * it can react.
 */
export function pieceInFront(
  pieces: readonly PuzzlePiece[],
  board: Board,
  pos: Vec,
  facing: Facing,
): PuzzlePiece | undefined {
  const candidates = PAW_KINDS.flatMap((kind) =>
    pieces.filter((piece) => piece.kind === kind && takesPaw(piece, board)),
  );
  const nearest = candidates.map(({ objectId, min, max }) => {
    // Only a block leaves the cell that the map gives it.
    const moved = board.blockCell(objectId);
    return cellsRect(moved ?? min, moved ?? max).clamp(pos);
  });
  const picked = pickInteractable(pos, facing, nearest);
  return picked === undefined ? undefined : candidates[picked];
}

function takesPaw({ kind, objectId, key }: PuzzlePiece, board: Board): boolean {
  switch (kind) {
    case "pot":
      return board.potStanding(objectId);
    case "door":
      return key && !board.doorOpen(objectId);
    case "bramble":
      return board.brambleStanding(objectId);
    default:
      return true;
  }
}
