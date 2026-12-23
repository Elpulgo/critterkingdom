import { type Facing, toward } from "../entity/facing";
import type { Player } from "../entity/player";
import { Rect, Vec } from "../geom/geom";
import type { Board } from "./board";
import { type Cell, cellRange } from "./collision";
import type { Steering } from "./pointerWalk";

/** How long, in seconds, the critter must lean on a block to push it. */
export const PUSH_HOLD = 0.3;

/**
 * Absorbs the rounding of summed frame times: eighteen ticks of 1/60 s can add
 * up to a hair under 0.3.
 */
const PUSH_SLACK = 1e-9;

/**
 * How far, in world units, to look past the edge of the feet box for what stops
 * it. A wall leaves the box flush against it, give or take rounding.
 */
const TOUCH_REACH = 1 / 32;

/** The rounding to allow for in a feet box that is flush against a cell. */
const FLUSH_SLACK = 1e-9;

/**
 * Pushes a block that the critter leans on for long enough. It remembers the
 * lean under way from tick to tick, so one PushHold serves one critter on one
 * map.
 */
export class PushHold {
  /** The block that the critter leans on, which way and for how many seconds. */
  private lean?: { cell: Cell; facing: Facing; seconds: number };

  /**
   * Runs one tick, after the player's update, and returns whether it pushed a
   * block. The critter leans on a block while it is steered, does not move, and
   * the block is all that stops its feet box on the side it is steered to. It
   * then faces the block. After PUSH_HOLD seconds without a break the block is
   * pushed one cell, if it can move, and the time starts over.
   */
  update(
    dtSeconds: number,
    player: Player,
    steering: Steering | undefined,
    board: Board,
  ): boolean {
    const facing = steering && toward(player.facing, steering.way);
    const cell =
      facing && !player.moved()
        ? blockStopping(player.box(), facing, steering.byPointer, board)
        : undefined;
    if (!facing || !cell) {
      this.lean = undefined;
      return false;
    }
    // A held pointer does not turn a critter that stands still.
    player.facing = facing;

    const before = this.lean;
    const goesOn =
      before?.facing === facing &&
      before.cell.col === cell.col &&
      before.cell.row === cell.row;
    const seconds = (goesOn ? before.seconds : 0) + dtSeconds;
    if (seconds < PUSH_HOLD - PUSH_SLACK) {
      this.lean = { cell, facing, seconds };
      return false;
    }
    this.lean = undefined;
    return board.push(cell, facing);
  }
}

/**
 * The cell of the block that stops the feet box on its way to facing; undefined
 * when none does, or when a second block or another solid cell stops it too, so
 * that the push would not free the way.
 */
function blockStopping(
  box: Rect,
  facing: Facing,
  byPointer: boolean,
  { walls, blockAt }: Board,
): Cell | undefined {
  const { minCol, minRow, maxCol, maxRow } = cellRange(
    justPast(box, facing, byPointer),
  );
  let block: Cell | undefined;
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (!walls.solid(col, row)) {
        continue;
      }
      if (block || blockAt({ col, row }) === undefined) {
        return undefined;
      }
      block = { col, row };
    }
  }
  return block;
}

/**
 * The strip along the side of the feet box that faces facing. The walk to a held
 * pointer ends in the middle of the cell next to a block, a little short of it,
 * so with byPointer the strip lies past the side of that cell instead.
 */
function justPast(
  { min, max }: Rect,
  facing: Facing,
  byPointer: boolean,
): Rect {
  const up = (v: number) => (byPointer ? Math.ceil(v - FLUSH_SLACK) : v);
  const down = (v: number) => (byPointer ? Math.floor(v + FLUSH_SLACK) : v);
  switch (facing) {
    case "right":
      return new Rect(
        new Vec(up(max.x), min.y),
        new Vec(up(max.x) + TOUCH_REACH, max.y),
      );
    case "left":
      return new Rect(
        new Vec(down(min.x) - TOUCH_REACH, min.y),
        new Vec(down(min.x), max.y),
      );
    case "down":
      return new Rect(
        new Vec(min.x, up(max.y)),
        new Vec(max.x, up(max.y) + TOUCH_REACH),
      );
    case "up":
      return new Rect(
        new Vec(min.x, down(min.y) - TOUCH_REACH),
        new Vec(max.x, down(min.y)),
      );
  }
}
