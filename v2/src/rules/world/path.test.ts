import { describe, expect, it } from "vitest";
import { type Cell, Grid } from "./collision";
import { findPath, nearestReachable } from "./path";

/** A grid drawn as one text per row, where # is a wall and . an open cell. */
function gridOf(...rows: string[]): Grid {
  const grid = new Grid(rows[0].length, rows.length);
  for (const [row, cells] of rows.entries()) {
    for (const [col, cell] of [...cells].entries()) {
      grid.setSolid(col, row, cell === "#");
    }
  }
  return grid;
}

function cell(col: number, row: number): Cell {
  return { col, row };
}

describe("the path between two cells", () => {
  it("goes through the only gap in a wall by the shortest way", () => {
    const grid = gridOf(".......", ".......", "###.###", ".......", ".......");

    // The gap (3,2) can only be entered from (3,1) and left to (3,3), since the
    // diagonals into it cut the wall's corners. Straight along row 1, down
    // through the gap and straight along row 3 costs 8; any other route swaps
    // straight steps for dearer diagonals.
    expect(findPath(grid, cell(0, 1), cell(6, 3))).toEqual([
      cell(0, 1),
      cell(1, 1),
      cell(2, 1),
      cell(3, 1),
      cell(3, 2),
      cell(3, 3),
      cell(4, 3),
      cell(5, 3),
      cell(6, 3),
    ]);
  });

  it("does not squeeze diagonally between two solid corners", () => {
    const grid = gridOf(
      "....", //
      "..#.",
      ".#..",
      "....",
    );

    // Going round either solid cell takes six straight steps; every diagonal
    // that would shorten it cuts one of the two solid corners. Both ways round
    // cost the same; of equally good cells the search visits the upper row first.
    expect(findPath(grid, cell(1, 1), cell(2, 2))).toEqual([
      cell(1, 1),
      cell(1, 0),
      cell(2, 0),
      cell(3, 0),
      cell(3, 1),
      cell(3, 2),
      cell(2, 2),
    ]);
  });

  it("is the same one as in v1 when several are equally short", () => {
    const grid = gridOf(
      "......", //
      "......",
      "......",
      "......",
    );

    // Every path of three diagonal and two straight steps is equally short. Which
    // one it is depends on the order in which the search visits equal cells, down
    // to the rounding of their costs.
    expect(findPath(grid, cell(0, 0), cell(5, 3))).toEqual([
      cell(0, 0),
      cell(1, 1),
      cell(2, 1),
      cell(3, 2),
      cell(4, 3),
      cell(5, 3),
    ]);
  });

  it.each([
    ["the goal is enclosed by solid cells", cell(0, 0), cell(4, 3)],
    ["the start is enclosed by solid cells", cell(4, 3), cell(0, 0)],
    ["the goal is behind a closed wall", cell(0, 0), cell(4, 0)],
    ["the goal is solid", cell(0, 0), cell(2, 0)],
    ["the start is solid", cell(2, 1), cell(0, 0)],
    ["the goal is left of the grid", cell(0, 0), cell(-1, 0)],
    ["the goal is below the grid", cell(0, 0), cell(0, 4)],
    ["the start is right of the grid", cell(5, 0), cell(0, 0)],
    ["the start is above the grid", cell(1, -1), cell(0, 0)],
  ])("does not exist when %s", (_, from, to) => {
    // (4,3) is open but enclosed by (3,2), (4,2) and (3,3); (4,0) is open but
    // the wall in column 2 and row 2 shuts its corner off from the left side.
    const grid = gridOf(
      "..#..", //
      "..#..",
      "..###",
      "...#.",
    );

    expect(findPath(grid, from, to)).toBeUndefined();
  });

  it("is one cell long when it starts on the goal", () => {
    const grid = gridOf("..", "..");

    expect(findPath(grid, cell(1, 0), cell(1, 0))).toEqual([cell(1, 0)]);
  });
});

describe("the reachable cell nearest to a target", () => {
  // Everything open is reachable from (0,6): the gap in row 2 joins both sides
  // of the top wall.
  const walls = gridOf(
    "...#...",
    "...#...",
    ".......",
    ".#####.",
    ".#####.",
    ".#####.",
    ".......",
  );
  // (3,2) is open but sealed in: none of its eight neighbours is open.
  const pocket = gridOf(".......", ".#####.", ".##.##.", ".#####.", ".......");

  it.each([
    {
      rule: "is the one open cell beside a solid target",
      grid: walls,
      from: cell(0, 6),
      target: cell(2, 3),
      want: cell(2, 2),
    },
    {
      rule: "is the one in the lowest column on a tie within a row",
      grid: walls,
      from: cell(0, 6),
      target: cell(3, 0),
      want: cell(2, 0),
    },
    {
      rule: "is the one in the lowest row on a tie across rows",
      grid: walls,
      from: cell(0, 6),
      target: cell(3, 4),
      want: cell(3, 2),
    },
    {
      // (3,2) is 1 from the target; the reachable cells are 2 away at best.
      rule: "is not a nearer cell behind a closed wall",
      grid: pocket,
      from: cell(0, 0),
      target: cell(2, 2),
      want: cell(2, 0),
    },
    {
      rule: "is the start when nothing else is reachable",
      grid: pocket,
      from: cell(3, 2),
      target: cell(6, 4),
      want: cell(3, 2),
    },
  ])("$rule", ({ grid, from, target, want }) => {
    expect(nearestReachable(grid, from, target)).toEqual(want);
  });

  it.each([
    ["solid", cell(2, 0)],
    ["left of the grid", cell(-1, 0)],
    ["right of the grid", cell(3, 1)],
    ["above the grid", cell(0, -1)],
    ["below the grid", cell(0, 2)],
  ])("does not exist when the start is %s", (_, from) => {
    const grid = gridOf("..#", "...");

    expect(nearestReachable(grid, from, cell(0, 0))).toBeUndefined();
  });
});
