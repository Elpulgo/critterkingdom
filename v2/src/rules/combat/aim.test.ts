import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { aim } from "./aim";

const ORIGIN = new Vec(6.25, 6.25);
const RIGHT = new Vec(1, 0);
/** Along a 3-4-5 triangle, so its unit vector is (0.8, 0.6). */
const DIAGONAL = new Vec(4, 3);

/** The point 1.25 units from ORIGIN, degrees clockwise on screen from right. */
function atAngle(degrees: number): Vec {
  const angle = (degrees * Math.PI) / 180;
  return ORIGIN.add(new Vec(Math.cos(angle), Math.sin(angle)).scale(1.25));
}

function expectNear(got: Vec, want: Vec): void {
  expect(got.x).toBeCloseTo(want.x, 9);
  expect(got.y).toBeCloseTo(want.y, 9);
}

describe("aim assist", () => {
  it.each<{ name: string; facing: Vec; enemies: Vec[]; want: Vec }>([
    {
      name: "keeps the facing, as a unit vector, without any enemy",
      facing: DIAGONAL,
      enemies: [],
      want: new Vec(0.8, 0.6),
    },
    {
      name: "has no cone and no direction for a zero facing",
      facing: new Vec(0, 0),
      enemies: [new Vec(7.5, 6.25)],
      want: new Vec(0, 0),
    },
    {
      name: "turns to an enemy at the range limit of 2.5 units",
      facing: DIAGONAL,
      enemies: [new Vec(8.75, 6.25)],
      want: new Vec(1, 0),
    },
    {
      name: "ignores an enemy just beyond the range limit",
      facing: DIAGONAL,
      enemies: [new Vec(8.8125, 6.25)],
      want: new Vec(0.8, 0.6),
    },
    {
      name: "turns to an enemy 44 degrees to one side",
      facing: RIGHT,
      enemies: [atAngle(44)],
      want: new Vec(0.7193398003386512, 0.6946583704589973),
    },
    {
      name: "turns to an enemy 44 degrees to the other side",
      facing: RIGHT,
      enemies: [atAngle(-44)],
      want: new Vec(0.7193398003386512, -0.6946583704589973),
    },
    {
      name: "turns to an enemy exactly 45 degrees to one side",
      facing: RIGHT,
      enemies: [new Vec(6.875, 6.875)],
      want: new Vec(0.7071067811865476, 0.7071067811865476),
    },
    {
      name: "turns to an enemy exactly 45 degrees to the other side",
      facing: RIGHT,
      enemies: [new Vec(6.875, 5.625)],
      want: new Vec(0.7071067811865476, -0.7071067811865476),
    },
    {
      name: "ignores an enemy 46 degrees to one side",
      facing: RIGHT,
      enemies: [atAngle(46)],
      want: RIGHT,
    },
    {
      name: "ignores an enemy 46 degrees to the other side",
      facing: RIGHT,
      enemies: [atAngle(-46)],
      want: RIGHT,
    },
    {
      name: "ignores an enemy directly behind the player",
      facing: RIGHT,
      enemies: [new Vec(5, 6.25)],
      want: RIGHT,
    },
    {
      name: "ignores an enemy on top of the player",
      facing: RIGHT,
      enemies: [ORIGIN],
      want: RIGHT,
    },
  ])("$name", ({ facing, enemies, want }) => {
    expectNear(aim(ORIGIN, facing, enemies), want);
  });

  it("turns to the nearest enemy in the cone, the first of two equally near, past nearer ones outside it", () => {
    const enemies = [
      new Vec(-0.3125, 0), // behind, 0.3125 away
      new Vec(0, 0.625), // 90 degrees off, 0.625 away
      new Vec(1.875, 0), // in the cone, 1.875 away
      new Vec(1, 0.75), // in the cone, 1.25 away
      new Vec(1, -0.75), // in the cone, 1.25 away as well
    ];

    expectNear(aim(new Vec(0, 0), RIGHT, enemies), new Vec(0.8, 0.6));
  });
});
