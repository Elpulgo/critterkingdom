import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { Grid } from "./collision";
import { parseMap } from "./tilemap";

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

/** The solid cells of a grid, drawn as gridOf takes them. */
function drawn(grid: Grid): string[] {
  return Array.from({ length: grid.rows }, (_, row) =>
    Array.from({ length: grid.cols }, (_, col) =>
      grid.solid(col, row) ? "#" : ".",
    ).join(""),
  );
}

function rect(minX: number, minY: number, maxX: number, maxY: number): Rect {
  return new Rect(new Vec(minX, minY), new Vec(maxX, maxY));
}

/** The collision grid of a map with these layers and a tileset of two tiles. */
function collisionOf(cols: number, rows: number, layers: object[]): Grid {
  return parseMap({
    orientation: "orthogonal",
    infinite: false,
    width: cols,
    height: rows,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [{ firstgid: 1, name: "solid", tilecount: 2 }],
    layers,
  }).collision;
}

describe("the collision grid of a map", () => {
  it("is solid where a tile collision layer has a tile, and never outside the map", () => {
    const grid = collisionOf(3, 2, [
      {
        name: "collision",
        type: "tilelayer",
        width: 3,
        height: 2,
        data: [0, 1, 0, 2, 0, 2147483649],
      },
    ]);

    expect(drawn(grid)).toEqual([".#.", "#.#"]);
    for (const [col, row] of [
      [-1, 0],
      [-1, 1],
      [0, -1],
      [3, 0],
      [0, 2],
      [10, 10],
    ]) {
      expect(grid.solid(col, row), `cell ${col},${row}`).toBe(false);
    }
  });

  it("is solid in every cell that an object of the collision layer overlaps, not in cells it touches", () => {
    const grid = collisionOf(4, 3, [
      {
        name: "collision",
        type: "objectgroup",
        objects: [
          // From (0.5, 0.5) to (2, 1.5) in tiles: it only touches column 2.
          { id: 1, x: 64, y: 64, width: 192, height: 128 },
          // Exactly the cell in column 3 and row 2.
          { id: 2, x: 384, y: 256, width: 128, height: 128 },
          // A point inside the cell in column 3 and row 0 covers no area.
          { id: 3, x: 448, y: 64, width: 0, height: 0, point: true },
        ],
      },
    ]);

    expect(drawn(grid)).toEqual(["##..", "##..", "...#"]);
  });

  it("is open everywhere without a collision layer", () => {
    expect(drawn(collisionOf(2, 2, []))).toEqual(["..", ".."]);
  });
});

describe("Grid", () => {
  it.each([
    {
      name: "stops at the left edge of a solid cell when it moves right",
      box: rect(0.125, 1.125, 0.875, 1.75),
      delta: new Vec(0.3125, 0),
      want: new Vec(0.125, 0),
    },
    {
      name: "stops at the right edge of a solid cell when it moves left",
      box: rect(2.1875, 1.125, 2.9375, 1.75),
      delta: new Vec(-0.375, 0),
      want: new Vec(-0.1875, 0),
    },
    {
      name: "stops at the top edge of a solid cell when it moves down",
      box: rect(1.125, 0.1875, 1.875, 0.8125),
      delta: new Vec(0, 0.4375),
      want: new Vec(0, 0.1875),
    },
    {
      name: "stops at the bottom edge of a solid cell when it moves up",
      box: rect(1.125, 2.125, 1.875, 2.75),
      delta: new Vec(0, -0.3125),
      want: new Vec(0, -0.125),
    },
    {
      name: "moves the whole way in open space",
      box: rect(0.125, 0.125, 0.875, 0.75),
      delta: new Vec(0.25, 0.1875),
      want: new Vec(0.25, 0.1875),
    },
    {
      name: "moves freely along the edge of a solid cell it touches",
      box: rect(0.25, 0.375, 1, 1),
      delta: new Vec(0, 0.3125),
      want: new Vec(0, 0.3125),
    },
  ])("a sliding box $name", ({ box, delta, want }) => {
    const grid = gridOf("...", ".#.", "...");

    expect(grid.slide(box, delta)).toEqual(want);
  });

  it.each([
    {
      wall: "right of it",
      box: rect(1.125, 0.25, 1.875, 0.875),
      delta: new Vec(0.3125, 0.25),
      want: new Vec(0.125, 0.25),
    },
    {
      wall: "below it",
      box: rect(0.25, 1.3125, 1, 1.9375),
      delta: new Vec(0.1875, 0.25),
      want: new Vec(0.1875, 0.0625),
    },
  ])(
    "a box that moves diagonally slides along the wall $wall",
    ({ box, delta, want }) => {
      const grid = gridOf("..#", "..#", "###");

      expect(grid.slide(box, delta)).toEqual(want);
    },
  );

  it("a cell made solid on a clone blocks the clone but not the original", () => {
    const original = gridOf("...");
    const clone = original.clone();
    clone.setSolid(1, 0, true);

    // A box in the first cell, 0.125 short of the middle cell.
    const box = rect(0.125, 0.25, 0.875, 0.75);
    const delta = new Vec(0.375, 0);
    expect(clone.slide(box, delta)).toEqual(new Vec(0.125, 0));
    expect(original.slide(box, delta)).toEqual(delta);
  });

  // Cells whose place in a list of rows would be that of a real cell.
  it.each([
    [-1, 0],
    [-1, 1],
    [3, 0],
    [3, 1],
    [0, -1],
    [2, 2],
  ])("making the outside cell %i,%i solid changes no cell", (col, row) => {
    const grid = gridOf("...", "...");

    grid.setSolid(col, row, true);

    expect(drawn(grid)).toEqual(["...", "..."]);
  });

  it("a locked door closes the gap in a wall until it is unblocked, and never opens the wall", () => {
    const wall = [".......", ".......", "###.###", ".......", "......."];
    const grid = gridOf(...wall);
    // The door reaches half a cell into the wall on both sides of the gap.
    const door = rect(2.5, 2, 4.5, 3);
    // A box just above the gap that moves down into it.
    const box = rect(3.125, 1.125, 3.875, 1.75);
    const down = new Vec(0, 0.625);

    grid.setBlocked(door, true);

    expect(drawn(grid)).toEqual([
      ".......",
      ".......",
      "#######",
      ".......",
      ".......",
    ]);
    expect(grid.slide(box, down)).toEqual(new Vec(0, 0.25));

    grid.setBlocked(door, false);

    expect(drawn(grid)).toEqual(wall);
    expect(grid.slide(box, down)).toEqual(down);
  });

  it("an area that reaches past the edges of the grid blocks only the cells inside", () => {
    const grid = gridOf("...", "...", "...");

    grid.setBlocked(rect(2, -1, 5, 1), true);
    grid.setBlocked(rect(-2, 2, 1, 4), true);

    expect(drawn(grid)).toEqual(["..#", "...", "#.."]);
  });

  it("a clone keeps the blocked cells, and blocking a cell of it leaves the original alone", () => {
    const original = gridOf("....", "....");
    original.setBlocked(rect(0, 0, 1, 1), true);

    const clone = original.clone();
    clone.setBlocked(rect(3, 1, 4, 2), true);

    expect(drawn(clone)).toEqual(["#...", "...#"]);
    expect(drawn(original)).toEqual(["#...", "...."]);
  });
});
