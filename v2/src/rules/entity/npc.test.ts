import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { seededRng } from "../random";
import { Grid } from "../world/collision";
import type { Facing } from "./facing";
import { Npc } from "./npc";

/** One tick at 60 ticks per second. A villager walks 0.025 in one tick. */
const TICK = 1 / 60;

const MINUTE = 60 * 60;

/** A critter so far off that no villager notices it. */
const FAR = new Vec(62.5, 62.5);

/** Open ground to wander on, with a villager starting at its centre. */
const OPEN_AREA = new Rect(new Vec(4, 4), new Vec(8.5, 8.5));
const OPEN_CENTRE = new Vec(6.25, 6.25);

/** Updates the villager for some ticks with the critter's feet at critter. */
function wait(npc: Npc, ticks: number, critter: Vec): void {
  for (let i = 0; i < ticks; i++) {
    npc.update(TICK, critter);
  }
}

describe("a villager", () => {
  it("wanders inside its area and never stands in a solid cell", () => {
    // The area is 3 by 3 cells, and its middle cell, from (2, 2) to (3, 3), is
    // solid.
    const walls = new Grid(5, 5);
    walls.setSolid(2, 2, true);
    const area = new Rect(new Vec(1, 1), new Vec(4, 4));
    const npc = new Npc(
      "grandma_hedgehog",
      new Vec(1.5, 1.75),
      area,
      seededRng(1),
    );
    npc.walls = walls;

    let walked = 0;
    let longestStep = 0;
    let lastMoved = 0;
    for (let i = 0; i < MINUTE; i++) {
      const before = npc.pos;
      npc.update(TICK, FAR);
      const step = npc.pos.sub(before).len();
      walked += step;
      longestStep = Math.max(longestStep, step);
      if (step > 0) {
        lastMoved = i;
      }
      // A rest is at most 3 seconds, so only a villager stuck on a walk into
      // the solid cell stands still for 10.
      expect(i - lastMoved, `tick ${i}: ticks still`).toBeLessThan(10 * 60);

      expect(area.contains(npc.pos), `tick ${i}: inside the area`).toBe(true);
      const { min, max } = npc.box();
      const inSolidCell = max.x > 2 && min.x < 3 && max.y > 2 && min.y < 3;
      expect(inSolidCell, `tick ${i}: in the solid cell`).toBe(false);
    }
    expect(walked).toBeGreaterThan(1);
    expect(longestStep).toBeCloseTo(0.025, 9);
  });

  it("stays where it stands when its area has no size", () => {
    const pos = new Vec(2.5, 2.5);
    const npc = new Npc("baker_badger", pos, new Rect(pos, pos), seededRng(1));

    wait(npc, MINUTE, FAR);

    expect(npc.pos).toEqual(pos);
  });

  it.each<{ name: string; critter: Vec; want: Facing }>([
    { name: "above", critter: new Vec(6.25, 4.375), want: "up" },
    { name: "below", critter: new Vec(6.25, 8.125), want: "down" },
    { name: "to the left", critter: new Vec(4.375, 6.25), want: "left" },
    { name: "to the right", critter: new Vec(8.125, 6.25), want: "right" },
    {
      name: "diagonally left and up, more up",
      critter: new Vec(5.625, 4.375),
      want: "up",
    },
    {
      name: "exactly diagonal, which faces sideways",
      critter: new Vec(7.5, 5),
      want: "right",
    },
    {
      name: "at the edge of the range",
      critter: new Vec(6.25, 3.75),
      want: "up",
    },
  ])("stops and faces a nearby critter: $name", ({ critter, want }) => {
    const npc = new Npc(
      "grandma_hedgehog",
      OPEN_CENTRE,
      OPEN_AREA,
      seededRng(1),
    );

    // Left alone it would walk off within 3 seconds.
    wait(npc, 10 * 60, critter);

    expect(npc.pos).toEqual(OPEN_CENTRE);
    expect(npc.facing).toBe(want);
  });

  it.each([
    { name: "1 second at the least", roll: 0, restTicks: 60 },
    { name: "3 seconds at the most", roll: 1 - 1e-9, restTicks: 180 },
  ])(
    "ignores a far critter, stops for a near one, and rests and wanders again once it leaves: $name",
    ({ roll, restTicks }) => {
      const npc = new Npc("baker_badger", OPEN_CENTRE, OPEN_AREA, () => roll);

      // The critter is 2.5625 below, just out of range: the villager sets off
      // as if alone. The tick on either side absorbs the rounding of summed
      // ticks.
      const outOfRange = new Vec(6.25, 8.8125);
      wait(npc, restTicks - 1, outOfRange);
      expect(npc.pos).toEqual(OPEN_CENTRE);
      wait(npc, 2, outOfRange);
      expect(npc.pos).not.toEqual(OPEN_CENTRE);

      // The critter comes up beside the walking villager, which stops at once.
      const stopped = npc.pos;
      wait(npc, 5 * 60, stopped.add(new Vec(1.25, 0)));
      expect(npc.pos).toEqual(stopped);

      wait(npc, restTicks - 1, FAR);
      expect(npc.pos).toEqual(stopped);
      wait(npc, 2, FAR);
      expect(npc.pos).not.toEqual(stopped);
    },
  );
});
