import type { Cell, Grid } from "./collision";

/**
 * The eight steps to a next cell, in the order they are tried: a fixed order, so
 * that the same grid, start and goal always give the same path. The straight
 * steps come first.
 */
const STEPS: readonly Cell[] = [
  { col: 0, row: -1 },
  { col: 1, row: 0 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
  { col: 1, row: -1 },
  { col: 1, row: 1 },
  { col: -1, row: 1 },
  { col: -1, row: -1 },
];

/**
 * What a diagonal step costs less than the two straight steps it replaces: √2 - 2.
 * It is written out because Math.SQRT2 - 2 is rounded twice and ends up one bit
 * off v1's constant, which can order two equally long paths differently.
 */
const DIAGONAL_SAVING = -0.5857864376269049512;

/**
 * The cheapest path of open cells between two cells, both included. It moves in
 * eight directions, a straight step costs 1 and a diagonal one √2, and it never
 * cuts the corner of a solid cell. Undefined when either end is solid or outside
 * the grid, or when no path exists. A path to the cell it starts on is that one
 * cell.
 */
export function findPath(grid: Grid, from: Cell, to: Cell): Cell[] | undefined {
  if (!grid.open(from.col, from.row) || !grid.open(to.col, to.row)) {
    return undefined;
  }
  const start = indexOf(grid, from);
  const goal = indexOf(grid, to);
  const cost = new Array<number>(grid.cols * grid.rows).fill(Infinity);
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();
  const queue = new PathQueue();

  cost[start] = 0;
  const startEstimate = estimate(from, to);
  queue.push({ index: start, f: startEstimate, h: startEstimate });
  for (let node = queue.pop(); node; node = queue.pop()) {
    const { index } = node;
    // A cell is queued again when a cheaper way to it is found.
    if (closed.has(index)) {
      continue;
    }
    closed.add(index);
    if (index === goal) {
      return walkBack(grid, cameFrom, goal);
    }
    const cell = cellOf(grid, index);
    for (const next of nextCells(grid, cell)) {
      const nextIndex = indexOf(grid, next);
      const diagonal = next.col !== cell.col && next.row !== cell.row;
      const nextCost = cost[index] + (diagonal ? Math.SQRT2 : 1);
      if (closed.has(nextIndex) || nextCost >= cost[nextIndex]) {
        continue;
      }
      cost[nextIndex] = nextCost;
      cameFrom.set(nextIndex, index);
      const h = estimate(next, to);
      queue.push({ index: nextIndex, f: nextCost + h, h });
    }
  }
  return undefined;
}

/**
 * The cell nearest to target, in a straight line from centre to centre, of all
 * cells that findPath can reach from a start, the start itself included. Of
 * equally near cells it is the one in the lowest row, then in the lowest column.
 * The target may be solid or outside the grid. Undefined only when the start is
 * solid or outside the grid.
 */
export function nearestReachable(
  grid: Grid,
  from: Cell,
  target: Cell,
): Cell | undefined {
  if (!grid.open(from.col, from.row)) {
    return undefined;
  }
  // A Set also visits what is added to it during the loop.
  const reached = new Set([indexOf(grid, from)]);
  for (const index of reached) {
    for (const next of nextCells(grid, cellOf(grid, index))) {
      reached.add(indexOf(grid, next));
    }
  }

  // Row by row, and only a strictly nearer cell replaces the nearest so far.
  let nearest: Cell | undefined;
  let nearestDistance = Infinity;
  for (let index = 0; index < grid.cols * grid.rows; index++) {
    if (!reached.has(index)) {
      continue;
    }
    const cell = cellOf(grid, index);
    const distance =
      (cell.col - target.col) ** 2 + (cell.row - target.row) ** 2;
    if (distance < nearestDistance) {
      nearest = cell;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/**
 * The cells one step from an open cell, in the order of STEPS. A diagonal step
 * needs both cells beside it open, so that it cuts no solid corner.
 */
function* nextCells(grid: Grid, { col, row }: Cell): Generator<Cell> {
  for (const step of STEPS) {
    const next = { col: col + step.col, row: row + step.row };
    // For a straight step these two are the cell itself and the next one.
    if (
      grid.open(next.col, next.row) &&
      grid.open(next.col, row) &&
      grid.open(col, next.row)
    ) {
      yield next;
    }
  }
}

/** What the cheapest path between two cells costs on a grid without walls. */
function estimate(a: Cell, b: Cell): number {
  const cols = Math.abs(a.col - b.col);
  const rows = Math.abs(a.row - b.row);
  return cols + rows + DIAGONAL_SAVING * Math.min(cols, rows);
}

/** The cells from the start of a search to the cell at index last. */
function walkBack(
  grid: Grid,
  cameFrom: ReadonlyMap<number, number>,
  last: number,
): Cell[] {
  const path: Cell[] = [];
  for (
    let index: number | undefined = last;
    index !== undefined;
    index = cameFrom.get(index)
  ) {
    path.push(cellOf(grid, index));
  }
  return path.reverse();
}

/** The place of a cell in the grid, counted row by row. */
function indexOf(grid: Grid, { col, row }: Cell): number {
  return row * grid.cols + col;
}

function cellOf(grid: Grid, index: number): Cell {
  return { col: index % grid.cols, row: Math.floor(index / grid.cols) };
}

/** A cell that a search still has to visit. */
interface PathNode {
  /** The cell's place in the grid. */
  readonly index: number;
  /** The cost to the cell plus the estimate from there to the goal. */
  readonly f: number;
  /** The estimate from the cell to the goal. */
  readonly h: number;
}

/**
 * Whether a search visits a before b: by f, then h, then the cell's place in the
 * grid, so that no two cells are ever equal and the search is deterministic.
 */
function isBefore(a: PathNode, b: PathNode): boolean {
  if (a.f !== b.f) {
    return a.f < b.f;
  }
  if (a.h !== b.h) {
    return a.h < b.h;
  }
  return a.index < b.index;
}

/** A binary heap that gives its nodes back in the order of isBefore. */
class PathQueue {
  private readonly nodes: PathNode[] = [];

  push(node: PathNode): void {
    const { nodes } = this;
    let at = nodes.length;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (!isBefore(node, nodes[parent])) {
        break;
      }
      nodes[at] = nodes[parent];
      at = parent;
    }
    nodes[at] = node;
  }

  pop(): PathNode | undefined {
    const { nodes } = this;
    const first = nodes[0];
    const last = nodes.pop();
    if (last === undefined || nodes.length === 0) {
      return last;
    }
    let at = 0;
    for (;;) {
      let child = 2 * at + 1;
      if (
        child + 1 < nodes.length &&
        isBefore(nodes[child + 1], nodes[child])
      ) {
        child++;
      }
      if (child >= nodes.length || !isBefore(nodes[child], last)) {
        break;
      }
      nodes[at] = nodes[child];
      at = child;
    }
    nodes[at] = last;
    return first;
  }
}
