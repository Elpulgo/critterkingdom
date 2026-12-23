import { feetBox } from "../entity/body";
import { Rect, Vec } from "../geom/geom";
import { type Cell, cellRange, type Grid } from "./collision";
import { findPath, nearestReachable } from "./path";

/** The feet box of a character that stands on (0, 0). */
const BOX = feetBox(new Vec(0, 0));

/** A walk that planRoute has planned. */
export interface PlannedRoute {
  /** The points to walk to in turn, in straight lines; there is at least one. */
  readonly route: Vec[];
  /**
   * Whether the route ends on the tapped spot, or on the nearest spot in its cell
   * where the feet box fits. If not, it ends in the nearest reachable cell.
   */
  readonly toTap: boolean;
}

/**
 * The route for a critter with its feet at from to walk to a tapped spot, around
 * solid cells. The tap must lie inside the walkable area.
 *
 * A clear straight line is the whole route. Otherwise the route follows findPath
 * to the tapped cell, or to the nearest reachable cell when the tapped one is
 * solid or cannot be reached, and skips every cell that it can walk past in a
 * straight line.
 */
export function planRoute(grid: Grid, from: Vec, tap: Vec): PlannedRoute {
  if (isClear(grid, from, tap)) {
    return { route: [tap], toTap: true };
  }
  const start = standingCell(grid, from);
  const goal = cellAt(grid, tap);
  let end = tap;
  if (grid.open(goal.col, goal.row)) {
    // Ending where the box does not fit would leave the critter blocked just
    // short of the end, never arriving while the pointer is held.
    end = fitInCell(grid, tap);
    if (isClear(grid, from, end)) {
      return { route: [end], toTap: true };
    }
  }

  const path = findPath(grid, start, goal);
  if (path) {
    const points = [...path.map(waypoint), end];
    return { route: straightened(grid, from, points), toTap: true };
  }
  const nearest = nearestReachable(grid, start, goal);
  const detour = nearest && findPath(grid, start, nearest);
  if (!detour) {
    // The critter stands in a solid cell, which walking never leads to. Walking
    // straight is better than not walking at all.
    return { route: [end], toTap: true };
  }
  return {
    route: straightened(grid, from, detour.map(waypoint)),
    toTap: false,
  };
}

/**
 * The spot nearest to feet, in the same cell, where the feet box overlaps no
 * solid cell, so that a walk that ends there can arrive: feet itself when the box
 * fits there. The cell that feet is in must be open.
 */
export function fitInCell(grid: Grid, feet: Vec): Vec {
  // The box is narrower and shorter than a cell and stands on feet, so it only
  // reaches into the cells to the left, to the right and in the row above.
  const { col, row } = cellAt(grid, feet);
  const minX = col - BOX.min.x;
  const maxX = col + 1 - BOX.max.x;
  const minY = row - BOX.min.y;
  let { x, y } = feet;

  if (grid.solid(col - 1, row)) {
    x = Math.max(x, minX);
  }
  if (grid.solid(col + 1, row)) {
    x = Math.min(x, maxX);
  }
  if (grid.solid(col, row - 1)) {
    y = Math.max(y, minY);
  }
  // The box clears a solid cell diagonally above by moving sideways or down:
  // whichever is shorter, and down when they are equal.
  if (y < minY && x < minX && grid.solid(col - 1, row - 1)) {
    if (minX - x < minY - y) {
      x = minX;
    } else {
      y = minY;
    }
  }
  if (y < minY && x > maxX && grid.solid(col + 1, row - 1)) {
    if (x - maxX < minY - y) {
      x = maxX;
    } else {
      y = minY;
    }
  }
  return new Vec(x, y);
}

/**
 * Where a character can stand that should stand on feet, but does not fit there:
 * the nearest spot in the cell that feet is in, or in the nearest cell that can
 * be reached from home when that one cannot. Undefined when home is solid.
 */
export function standNear(grid: Grid, feet: Vec, home: Vec): Vec | undefined {
  const wanted = cellAt(grid, feet);
  const cell = nearestReachable(grid, cellAt(grid, home), wanted);
  if (!cell) {
    return undefined;
  }
  return cell.col === wanted.col && cell.row === wanted.row
    ? fitInCell(grid, feet)
    : waypoint(cell);
}

/**
 * The cell that holds a point. A point outside the grid counts as in the cell
 * nearest to it, and so does one on the right or bottom edge of the map.
 */
export function cellAt(grid: Grid, p: Vec): Cell {
  return {
    col: Math.max(0, Math.min(Math.floor(p.x), grid.cols - 1)),
    row: Math.max(0, Math.min(Math.floor(p.y), grid.rows - 1)),
  };
}

/** The cell that holds the middle of the feet box of a character at feet. */
export function standingCell(grid: Grid, feet: Vec): Cell {
  return cellAt(grid, new Vec(feet.x, feet.y + BOX.min.y / 2));
}

/** Where the feet are when the feet box is in the middle of a cell. */
function waypoint({ col, row }: Cell): Vec {
  return new Vec(col + 0.5, row + (1 - BOX.min.y) / 2);
}

/**
 * The points of a walk without those it does not need: from every point it heads
 * for the furthest one that it can walk to in a straight line.
 */
function straightened(grid: Grid, from: Vec, points: readonly Vec[]): Vec[] {
  const route: Vec[] = [];
  let pos = from;
  let next = 0;
  while (next < points.length) {
    let furthest = points.length - 1;
    while (furthest > next && !isClear(grid, pos, points[furthest])) {
      furthest--;
    }
    const point = points[furthest];
    if (!point.sub(pos).isZero()) {
      route.push(point);
      pos = point;
    }
    next = furthest + 1;
  }
  return route.length > 0 ? route : [pos];
}

/**
 * Whether the feet box can move in a straight line from a to b without
 * overlapping a solid cell on the way. As in Grid.slide, touching a cell's edge
 * is no overlap.
 */
function isClear(grid: Grid, a: Vec, b: Vec): boolean {
  const from = feetBox(a);
  const to = feetBox(b);
  const delta = b.sub(a);
  const swept = new Rect(
    new Vec(Math.min(from.min.x, to.min.x), Math.min(from.min.y, to.min.y)),
    new Vec(Math.max(from.max.x, to.max.x), Math.max(from.max.y, to.max.y)),
  );
  const { minCol, minRow, maxCol, maxRow } = cellRange(swept);
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (!grid.solid(col, row)) {
        continue;
      }
      // The box hits the cell if it overlaps it on both axes at the same moment
      // of the move, which runs from 0 to 1.
      const x = overlapTime(from.min.x, from.max.x, delta.x, col);
      const y = overlapTime(from.min.y, from.max.y, delta.y, row);
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (start < end && start < 1 && end > 0) {
        return false;
      }
    }
  }
  return true;
}

/**
 * When, along one axis, a box from min to max that moves by delta in one unit of
 * time overlaps the cell that begins at cell. The start is after the end when it
 * never does.
 */
function overlapTime(
  min: number,
  max: number,
  delta: number,
  cell: number,
): { start: number; end: number } {
  if (delta === 0) {
    const overlaps = min < cell + 1 && max > cell;
    return overlaps
      ? { start: -Infinity, end: Infinity }
      : { start: Infinity, end: -Infinity };
  }
  const a = (cell - max) / delta;
  const b = (cell + 1 - min) / delta;
  return { start: Math.min(a, b), end: Math.max(a, b) };
}
