import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import type { Facing } from "./facing";
import { Follower } from "./follower";
import { WALK_SPEED } from "./player";

/** How far the leader walks in one tick at 60 ticks per second. */
const STEP = WALK_SPEED / 60;

const START = new Vec(6.25, 3.125);

/**
 * Walks a leader from a point along each leg in turn, one tick at a time, with
 * the follower updated after every step. Returns where the leader ends.
 */
function walkLeader(follower: Follower, from: Vec, ...legs: Vec[]): Vec {
  let pos = from;
  for (const leg of legs) {
    const end = pos.add(leg);
    while (pos !== end) {
      const left = end.sub(pos);
      pos = left.len() <= STEP ? end : pos.add(left.clampLen(STEP));
      follower.update(pos);
    }
  }
  return pos;
}

describe("a follower", () => {
  it.each<{ name: string; legs: Vec[]; pos: Vec; facing: Facing }>([
    {
      name: "after a straight walk right it is 0.875 behind on the line",
      legs: [new Vec(2.5, 0)],
      pos: new Vec(7.875, 3.125),
      facing: "right",
    },
    {
      name: "around a corner it is on the vertical leg, not the diagonal",
      legs: [new Vec(1.875, 0), new Vec(0, 1.875)],
      pos: new Vec(8.125, 4.125),
      facing: "down",
    },
    {
      name: "just past a corner it is still on the first leg",
      legs: [new Vec(1.875, 0), new Vec(0, 0.375)],
      pos: new Vec(7.625, 3.125),
      facing: "right",
    },
  ])(
    "stays a step behind on the path the leader walked: $name",
    ({ legs, pos, facing }) => {
      const follower = new Follower(START);

      walkLeader(follower, START, ...legs);

      expect(follower.pos.x).toBeCloseTo(pos.x, 9);
      expect(follower.pos.y).toBeCloseTo(pos.y, 9);
      expect(follower.facing).toBe(facing);
    },
  );

  it("stands still while the leader does", () => {
    const follower = new Follower(START);
    const leader = walkLeader(follower, START, new Vec(2.5, 0));
    const { pos, facing } = follower;

    for (let i = 0; i < 30; i++) {
      follower.update(new Vec(leader.x, leader.y));
    }

    expect(follower.pos).toEqual(pos);
    expect(follower.facing).toBe(facing);
  });

  it("waits where it stands until the leader is a full step ahead", () => {
    const follower = new Follower(START);

    walkLeader(follower, START, new Vec(0.8125, 0));

    expect(follower.pos).toEqual(START);
    expect(follower.facing).toBe("down");
  });

  it("forgets the leader's trail when it is placed somewhere else", () => {
    const follower = new Follower(START);
    walkLeader(follower, START, new Vec(2.5, 0));
    const warp = new Vec(18.75, 12.5);

    follower.place(warp);
    expect(follower.pos).toEqual(warp);

    // The leader arrives at the same spot and walks less than a step.
    follower.update(warp);
    walkLeader(follower, warp, new Vec(0, -0.625));

    expect(follower.pos).toEqual(warp);
  });
});
