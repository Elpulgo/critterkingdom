import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import type { Facing } from "./facing";
import { pickInteractable } from "./interact";

/** The critter's feet in every case. */
const FEET = new Vec(6.25, 6.25);

interface Case {
  name: string;
  facing: Facing;
  /** The x and y of each candidate. */
  candidates: [number, number][];
  want: number | undefined;
}

describe("picking what the critter interacts with", () => {
  it.each<Case>([
    {
      name: "facing down picks the one below",
      facing: "down",
      candidates: [[6.25, 7.25]],
      want: 0,
    },
    {
      name: "facing up picks the one above",
      facing: "up",
      candidates: [[6.25, 5.25]],
      want: 0,
    },
    {
      name: "facing left picks the one to the left",
      facing: "left",
      candidates: [[5.25, 6.25]],
      want: 0,
    },
    {
      name: "facing right picks the one to the right",
      facing: "right",
      candidates: [[7.25, 6.25]],
      want: 0,
    },
    {
      name: "facing down ignores a nearer one behind",
      facing: "down",
      candidates: [
        [6.25, 6],
        [6.25, 7.5],
      ],
      want: 1,
    },
    {
      name: "facing up ignores a nearer one behind",
      facing: "up",
      candidates: [
        [6.25, 6.5],
        [6.25, 5],
      ],
      want: 1,
    },
    {
      name: "facing left ignores a nearer one behind",
      facing: "left",
      candidates: [
        [6.5, 6.25],
        [5, 6.25],
      ],
      want: 1,
    },
    {
      name: "facing right ignores a nearer one behind",
      facing: "right",
      candidates: [
        [6, 6.25],
        [7.5, 6.25],
      ],
      want: 1,
    },
    {
      name: "only one behind picks nothing",
      facing: "down",
      candidates: [[6.25, 5.625]],
      want: undefined,
    },
    {
      name: "one straight to the side picks nothing",
      facing: "up",
      candidates: [
        [6.875, 6.25],
        [5.625, 6.25],
      ],
      want: undefined,
    },
    {
      // 0.625 along the facing, 1.125 across: 0.625 is less than half of 1.287.
      name: "one just outside the cone picks nothing",
      facing: "right",
      candidates: [[6.875, 7.375]],
      want: undefined,
    },
    {
      // 0.625 along the facing, 1.0625 across: 0.625 is more than half of 1.233.
      name: "one just inside the cone is picked",
      facing: "right",
      candidates: [[6.875, 7.3125]],
      want: 0,
    },
    {
      name: "the nearest of two in front wins",
      facing: "left",
      candidates: [
        [5, 6.25],
        [5.5, 6.5],
      ],
      want: 1,
    },
    {
      name: "the lower index wins a tie",
      facing: "down",
      candidates: [
        [6.625, 7],
        [5.875, 7],
      ],
      want: 0,
    },
    {
      name: "one exactly at reach is picked",
      facing: "down",
      candidates: [[6.25, 7.75]],
      want: 0,
    },
    {
      name: "one beyond reach picks nothing",
      facing: "down",
      candidates: [[6.25, 7.78125]],
      want: undefined,
    },
    {
      name: "one on the critter's feet picks nothing",
      facing: "down",
      candidates: [[6.25, 6.25]],
      want: undefined,
    },
    {
      name: "no candidates picks nothing",
      facing: "down",
      candidates: [],
      want: undefined,
    },
  ])("$name", ({ facing, candidates, want }) => {
    const points = candidates.map(([x, y]) => new Vec(x, y));

    expect(pickInteractable(FEET, facing, points)).toBe(want);
  });
});
