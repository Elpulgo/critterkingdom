import { beforeEach, describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { TICKS_PER_SECOND } from "../tick";
import { Grid } from "../world/collision";
import { overlap } from "./boxes";
import { SparkleShot } from "./sparkle";

const TICK = 1 / TICKS_PER_SECOND;

/** The ground of the hall, a map of 6 by 12 cells. */
const HALL = new Rect(new Vec(0, 0), new Vec(6, 12));

/** The walls of the hall; each test may add its own. */
let walls: Grid;
/** A sparkle shot straight down the hall from (3, 1.25). */
let shot: SparkleShot;

beforeEach(() => {
  walls = new Grid(6, 12);
  shot = new SparkleShot(new Vec(3, 1.25), new Vec(0, 1));
});

/** The hurt-box, 0.6 units square, of a thistle beast with its feet at (x, y). */
function beastAt(x: number, y: number): Rect {
  return new Rect(new Vec(x - 0.3, y - 0.8), new Vec(x + 0.3, y - 0.2));
}

/** Flies the shot for a number of ticks and returns the targets it touched. */
function fly(ticks: number, targets: Rect[] = []): Rect[] {
  const touched: Rect[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    shot.fly(TICK, walls, HALL, touching(targets, touched));
  }
  return touched;
}

/** Accepts the first target that the box touches and notes it in touched. */
function touching(targets: Rect[], touched: Rect[]) {
  return (box: Rect): boolean => {
    const target = targets.find((each) => overlap(each, box));
    if (target) {
      touched.push(target);
    }
    return target !== undefined;
  };
}

/** The hit box of 0.625 units around (x, y), up to rounding. */
function boxAround(x: number, y: number) {
  return {
    min: {
      x: expect.closeTo(x - 0.3125, 9),
      y: expect.closeTo(y - 0.3125, 9),
    },
    max: {
      x: expect.closeTo(x + 0.3125, 9),
      y: expect.closeTo(y + 0.3125, 9),
    },
  };
}

describe("a sparkle shot", () => {
  it("flies straight on at 5.625 units a second and fades after 6 units", () => {
    expect(shot.box()).toEqual(boxAround(3, 1.25));
    fly(1);
    expect(shot.box()).toEqual(boxAround(3, 1.34375));
    fly(62);
    expect(shot.box()).toEqual(boxAround(3, 7.15625));
    expect(shot.done).toBe(false);

    fly(1);
    expect(shot.box()).toEqual(boxAround(3, 7.25));
    expect(shot.done).toBe(true);

    fly(10);
    expect(shot.box()).toEqual(boxAround(3, 7.25));
  });

  it("fades on time when its steps add up to a hair less than its range", () => {
    // 6 units take 16/15 s.
    for (let step = 0; step < 160; step++) {
      shot.fly(1 / 150, walls, HALL, () => false);
    }

    expect(shot.done).toBe(true);
  });

  it("flies along a slanting direction as fast as along a straight one", () => {
    shot = new SparkleShot(new Vec(1, 1), new Vec(0.6, 0.8));

    fly(32);

    expect(shot.box()).toEqual(boxAround(2.8, 3.4));
  });

  it("hits an enemy far beyond the stick's reach and is gone where it touched it", () => {
    // The hurt-box is centred 4.5 units ahead. The boxes touch after 3.8875
    // units, in the 42nd tick, and the sparkle has flown 3.9375 units by then.
    const beast = beastAt(3, 6.25);

    expect(fly(90, [beast])).toEqual([beast]);

    expect(shot.done).toBe(true);
    expect(shot.box()).toEqual(boxAround(3, 5.1875));
  });

  it("does not hit an enemy farther away than its range", () => {
    expect(fly(90, [beastAt(3, 9.375)])).toEqual([]);

    expect(shot.done).toBe(true);
  });

  it("ends in front of a wall and hits nobody behind it", () => {
    // The wall fills the row from y 4 to 5.
    walls.setBlocked(new Rect(new Vec(0, 4), new Vec(6, 5)), true);

    expect(fly(90, [beastAt(3, 6.25)])).toEqual([]);

    // The 30th step would take its middle from 3.96875 to 4.0625.
    expect(shot.done).toBe(true);
    expect(shot.box()).toEqual(boxAround(3, 3.96875));
  });

  it("ends at the edge of the map", () => {
    shot = new SparkleShot(new Vec(3, 1.25), new Vec(0, -1));

    fly(90);

    // The 14th step would take its middle from 0.03125 to -0.0625.
    expect(shot.done).toBe(true);
    expect(shot.box()).toEqual(boxAround(3, 0.03125));
  });

  it("is spent on the first enemy on its line", () => {
    const near = beastAt(3, 5);
    const far = beastAt(3, 6.25);

    expect(fly(90, [far, near])).toEqual([near]);
  });

  it("hits an enemy that stands where it starts before it flies on", () => {
    const beast = beastAt(3, 1.75);

    expect(fly(90, [beast])).toEqual([beast]);

    expect(shot.box()).toEqual(boxAround(3, 1.25));
  });

  it("passes over no enemy, however late a step comes", () => {
    const beast = beastAt(3, 5);
    const touched: Rect[] = [];

    shot.fly(2, walls, HALL, touching([beast], touched));

    expect(touched).toEqual([beast]);
  });

  it("passes over no wall, however late a step comes", () => {
    // The wall fills the row from y 4 to 5.
    walls.setBlocked(new Rect(new Vec(0, 4), new Vec(6, 5)), true);

    shot.fly(2, walls, HALL, () => false);

    expect(shot.done).toBe(true);
    expect(shot.box()).toEqual(boxAround(3, 3.75));
  });

  it("flies no farther than its range in one late step", () => {
    shot.fly(10, walls, HALL, () => false);

    expect(shot.done).toBe(true);
    expect(shot.box()).toEqual(boxAround(3, 7.25));
  });
});
