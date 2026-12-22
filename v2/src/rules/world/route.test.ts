import { describe, expect, it } from "vitest";
import { feetBox } from "../entity/body";
import { Vec } from "../geom/geom";
import { Grid } from "./collision";
import { cellAt, fitInCell, planRoute } from "./route";

/**
 * A garden of 6 by 4 cells. A wall fills column 3 from the top down to row 2, so
 * that the only way past it is the gap below it, cell (3,3).
 */
const garden = new Grid(6, 4);
for (const row of [0, 1, 2]) {
  garden.setSolid(3, row, true);
}

/** Feet that centre the feet box in cell (1,1), west of the wall. */
const WEST = new Vec(1.5, 1.8125);
/** Feet that centre the feet box in cell (5,1), east of the wall. */
const EAST = new Vec(5.5, 1.8125);

/** Fails the test if a wall stops the feet box anywhere along a route. */
function expectNoWallInTheWay(grid: Grid, from: Vec, route: Vec[]): void {
  let start = from;
  for (const end of route) {
    const step = end.sub(start).scale(1 / 100);
    for (let i = 0; i < 100; i++) {
      const box = feetBox(start.add(step.scale(i)));
      expect(grid.slide(box, step)).toEqual(step);
    }
    start = end;
  }
}

describe("the route to a tapped spot", () => {
  it("is a straight line when nothing is in the way", () => {
    const tap = new Vec(2.25, 3.5);

    expect(planRoute(garden, WEST, tap)).toEqual({ route: [tap], toTap: true });
  });

  it("goes through the gap in a wall and ends on the spot behind it", () => {
    const tap = new Vec(5, 1.5);

    const { route, toTap } = planRoute(garden, WEST, tap);

    // Down to the cell left of the gap, through it to the cell on its right, and
    // from there straight to the spot.
    expect(route).toEqual([new Vec(2.5, 3.8125), new Vec(4.5, 3.8125), tap]);
    expect(toTap).toBe(true);
    expectNoWallInTheWay(garden, WEST, route);
  });

  it("ends in the nearest reachable cell when the tapped cell is solid", () => {
    const { route, toTap } = planRoute(garden, EAST, new Vec(3.5, 1.5));

    // Cells (2,1) and (4,1) are equally near to the tapped (3,1). The lower
    // column wins, so the critter goes round to the west side.
    expect(route).toEqual([
      new Vec(4.5, 3.8125),
      new Vec(2.5, 3.8125),
      new Vec(2.5, 1.8125),
    ]);
    expect(toTap).toBe(false);
    expectNoWallInTheWay(garden, EAST, route);
  });

  it("leads away from a wall that the critter stands right above", () => {
    // Row 1 is a wall with a gap at the right end, cell (2,1). The feet are on
    // the wall's top edge, which is where walking down against it stops them.
    const grid = new Grid(3, 3);
    grid.setSolid(0, 1, true);
    grid.setSolid(1, 1, true);
    const tap = new Vec(0.5, 2.75);

    expect(planRoute(grid, new Vec(0.5, 1), tap)).toEqual({
      route: [new Vec(2.5, 0.8125), new Vec(2.5, 2.8125), tap],
      toTap: true,
    });
  });

  it("is a straight line for a critter that is stuck in a wall", () => {
    const tap = new Vec(1.5, 1.5);

    expect(planRoute(garden, new Vec(3.5, 1.8125), tap)).toEqual({
      route: [tap],
      toTap: true,
    });
  });
});

describe("a tapped spot where the feet box does not fit", () => {
  // The box is 0.75 wide and 0.625 high, and the wall ends at y = 3.
  it.each([
    ["under a wall, down", new Vec(3.5, 3.25), new Vec(3.5, 3.625)],
    ["west of a wall, west", new Vec(2.875, 1.8125), new Vec(2.625, 1.8125)],
    ["east of a wall, east", new Vec(4.125, 1.8125), new Vec(4.375, 1.8125)],
    // Clear of the corner is 0.3125 sideways, but 0.5 down.
    ["west of a corner, west", new Vec(2.9375, 3.125), new Vec(2.625, 3.125)],
    ["east of a corner, east", new Vec(4.0625, 3.125), new Vec(4.375, 3.125)],
    // Clear of the corner is 0.25 sideways, but 0.125 down.
    ["low by a corner, down", new Vec(2.875, 3.5), new Vec(2.875, 3.625)],
  ])("moves out of the wall by the shortest way: %s", (_, tap, want) => {
    expect(fitInCell(garden, tap)).toEqual(want);

    const { route, toTap } = planRoute(garden, WEST, tap);
    expect(route.at(-1)).toEqual(want);
    expect(toTap).toBe(true);
  });

  it("stays where it is when the box fits there after all", () => {
    const spot = new Vec(2.625, 3.125);

    expect(fitInCell(garden, spot)).toEqual(spot);
  });
});

describe("the cell that holds a point", () => {
  it.each([
    ["inside the map", new Vec(2.75, 1.25), { col: 2, row: 1 }],
    [
      "on the bottom right corner of the map",
      new Vec(6, 4),
      { col: 5, row: 3 },
    ],
    ["above and left of the map", new Vec(-0.5, -2), { col: 0, row: 0 }],
  ])("is the nearest one of the map: %s", (_, point, want) => {
    expect(cellAt(garden, point)).toEqual(want);
  });
});
