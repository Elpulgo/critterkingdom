import { Rect, Vec } from "../geom/geom";
import type { GameMap } from "./tilemap";

/** A cell of a map, by its column and row. */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** A block of cells, from its first to its last column and row, both included. */
export interface CellRange {
  readonly minCol: number;
  readonly minRow: number;
  readonly maxCol: number;
  readonly maxRow: number;
}

/**
 * The cells that a rectangle in world units overlaps with positive area; a cell
 * it only touches is left out. The rectangle must have a positive area itself,
 * and the cells may lie outside the map.
 */
export function cellRange(rect: Rect): CellRange {
  return {
    minCol: Math.floor(rect.min.x),
    minRow: Math.floor(rect.min.y),
    maxCol: Math.ceil(rect.max.x) - 1,
    maxRow: Math.ceil(rect.max.y) - 1,
  };
}

/** The area of the cells from first to last, both included, in world units. */
export function cellsRect(first: Cell, last: Cell): Rect {
  return new Rect(
    new Vec(first.col, first.row),
    new Vec(last.col + 1, last.row + 1),
  );
}

/** The area of the cells that blocking rect blocks. */
export function blockedArea(rect: Rect): Rect {
  const { minCol, minRow, maxCol, maxRow } = cellRange(rect);
  return cellsRect({ col: minCol, row: minRow }, { col: maxCol, row: maxRow });
}

/**
 * The solid and open cells of a map. A cell is solid when it is a wall or when
 * setBlocked has blocked it, as a locked door does. Blocking never changes the
 * walls, so a wall stays solid when its cell is unblocked.
 */
export class Grid {
  readonly cols: number;
  readonly rows: number;
  /** The width and height of a cell in world units. */
  readonly tileSize = 1;
  private walls: boolean[];
  private blocked: boolean[];

  /** A grid with every cell open. */
  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.walls = new Array<boolean>(cols * rows).fill(false);
    this.blocked = new Array<boolean>(cols * rows).fill(false);
  }

  /** Whether a cell is solid; false for a cell outside the grid. */
  solid(col: number, row: number): boolean {
    if (!this.has(col, row)) {
      return false;
    }
    const cell = row * this.cols + col;
    return this.walls[cell] || this.blocked[cell];
  }

  /**
   * Whether a cell is inside the grid and not solid. A cell outside the grid is
   * neither solid nor open: nobody can ever stand there.
   */
  open(col: number, row: number): boolean {
    return this.has(col, row) && !this.solid(col, row);
  }

  /** Makes a cell a wall or not. A cell outside the grid stays not solid. */
  setSolid(col: number, row: number, solid: boolean): void {
    if (this.has(col, row)) {
      this.walls[row * this.cols + col] = solid;
    }
  }

  /**
   * Blocks or unblocks every cell that rect overlaps with positive area. A rect
   * without a positive area changes nothing.
   */
  setBlocked(rect: Rect, on: boolean): void {
    for (const { x: col, y: row } of cellsUnder(this, rect)) {
      this.blocked[row * this.cols + col] = on;
    }
  }

  /** A copy, blocked cells included, that changes apart from this grid. */
  clone(): Grid {
    const copy = new Grid(this.cols, this.rows);
    copy.walls = [...this.walls];
    copy.blocked = [...this.blocked];
    return copy;
  }

  /**
   * The part of delta that box can move. The box moves along x first and then
   * along y, and stops flush against a solid cell that it would overlap at the
   * end of either move. Cells it only passes on the way are not checked, so a
   * long delta can jump over a wall. Touching the edge of a solid cell does not
   * stop a box that moves along that edge. A box without a positive area moves
   * freely.
   */
  slide(box: Rect, delta: Vec): Vec {
    if (!hasArea(box)) {
      return delta;
    }
    const dx = this.slideAlong("x", box, delta.x);
    const dy = this.slideAlong("y", moved(box, new Vec(dx, 0)), delta.y);
    return new Vec(dx, dy);
  }

  private slideAlong(axis: "x" | "y", box: Rect, distance: number): number {
    const target = moved(
      box,
      axis === "x" ? new Vec(distance, 0) : new Vec(0, distance),
    );
    let allowed = distance;
    for (const cell of cellsUnder(this, target)) {
      if (!this.solid(cell.x, cell.y)) {
        continue;
      }
      // A box that already overlaps the cell has no gap: it stays put.
      if (distance > 0) {
        const gap = Math.max(cell[axis] - box.max[axis], 0);
        allowed = Math.min(allowed, gap);
      } else {
        const gap = Math.min(cell[axis] + 1 - box.min[axis], 0);
        allowed = Math.max(allowed, gap);
      }
    }
    return allowed;
  }

  private has(col: number, row: number): boolean {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }
}

/**
 * The collision grid of a map, from its collision layer. In a tile layer every
 * cell with a tile is solid, in an object layer every cell that an object
 * overlaps with positive area. Without the layer every cell is open.
 */
export function buildCollisionGrid(
  map: Pick<GameMap, "cols" | "rows" | "tileLayer" | "objectLayer">,
): Grid {
  const grid = new Grid(map.cols, map.rows);
  for (const [cell, gid] of map.tileLayer("collision")?.gids.entries() ?? []) {
    if (gid !== 0) {
      grid.setSolid(cell % map.cols, Math.floor(cell / map.cols), true);
    }
  }
  for (const object of map.objectLayer("collision")?.objects ?? []) {
    for (const { x: col, y: row } of cellsUnder(grid, object.rect())) {
      grid.setSolid(col, row, true);
    }
  }
  return grid;
}

/**
 * The cells of the grid, as their columns (x) and rows (y), that rect overlaps
 * with positive area.
 */
function* cellsUnder(grid: Grid, rect: Rect): Generator<Vec> {
  if (!hasArea(rect)) {
    return;
  }
  const { minCol, minRow, maxCol, maxRow } = cellRange(rect);
  const lastCol = Math.min(maxCol, grid.cols - 1);
  const lastRow = Math.min(maxRow, grid.rows - 1);
  for (let row = Math.max(minRow, 0); row <= lastRow; row++) {
    for (let col = Math.max(minCol, 0); col <= lastCol; col++) {
      yield new Vec(col, row);
    }
  }
}

function hasArea(rect: Rect): boolean {
  return rect.max.x > rect.min.x && rect.max.y > rect.min.y;
}

function moved(rect: Rect, delta: Vec): Rect {
  return new Rect(rect.min.add(delta), rect.max.add(delta));
}
