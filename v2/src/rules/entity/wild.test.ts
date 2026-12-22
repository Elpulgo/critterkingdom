import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { seededRng } from "../random";
import { Grid } from "../world/collision";
import type { Facing } from "./facing";
import { Wild } from "./wild";

/** One tick at 60 ticks per second. A hop lasts 21 ticks. */
const TICK = 1 / 60;

const MINUTE = 60 * 60;

/** A player so far off that no critter notices them. */
const FAR = new Vec(62.5, 62.5);

/** A zone with room to hop in every direction, and a spot at its centre. */
const OPEN_ZONE = new Rect(new Vec(0, 0), new Vec(12.5, 12.5));
const HOME = new Vec(6.25, 6.25);

/** Updates the critter for some ticks with the player's feet at player. */
function wait(wild: Wild, ticks: number, player: Vec): void {
  for (let i = 0; i < ticks; i++) {
    wild.update(TICK, player);
  }
}

describe("a wild critter", () => {
  it("rests and hops when left alone, and every hop ends inside its zone", () => {
    // The zone is so small that hops often aim past its edge.
    const zone = new Rect(new Vec(2.5, 2.5), new Vec(4, 3.5));
    const wild = new Wild(new Vec(3.25, 3), zone, seededRng(1));

    let stillTicks = 0;
    let hops = 0;
    let movingHops = 0;
    let highest = 0;
    let hopStart = wild.pos;
    for (let i = 0; i < MINUTE; i++) {
      const before = wild.pos;
      const stateBefore = wild.state();
      wild.update(TICK, FAR);

      expect(zone.contains(wild.pos), `tick ${i}: inside the zone`).toBe(true);
      if (wild.state() === "hopping") {
        if (stateBefore === "idle") {
          hopStart = before;
        }
        highest = Math.max(highest, wild.hopHeight());
        continue;
      }
      expect(wild.state(), `tick ${i}`).toBe("idle");
      expect(wild.hopHeight(), `tick ${i}: height at rest`).toBe(0);
      stillTicks++;
      if (stateBefore === "hopping") {
        hops++;
        if (!wild.pos.sub(hopStart).isZero()) {
          movingHops++;
        }
      } else {
        expect(wild.pos, `tick ${i}: position at rest`).toEqual(before);
      }
    }

    // Rests last 0.8 to 2.5 seconds and a hop 0.35, so a minute holds roughly
    // 20 to 50 hops.
    expect(hops).toBeGreaterThanOrEqual(20);
    expect(hops).toBeLessThanOrEqual(50);
    expect(movingHops).toBeGreaterThanOrEqual(hops / 2);
    expect(stillTicks).toBeGreaterThanOrEqual(MINUTE / 2);
    // No tick falls exactly on the top of the arc, at 0.375.
    expect(highest).toBeCloseTo(0.375, 2);
  });

  it.each([
    { name: "the shortest", roll: 0, restTicks: 48, landing: 6.5 },
    { name: "the longest", roll: 1 - 1e-9, restTicks: 150, landing: 7 },
  ])(
    "rests 0.8 to 2.5 seconds, then hops 0.25 to 0.75 far: $name",
    ({ roll, restTicks, landing }) => {
      // Both rolls make it hop to the right.
      const wild = new Wild(HOME, OPEN_ZONE, () => roll);
      // The player is 2.0625 to the left, just too far to be noticed.
      const outOfRange = new Vec(4.1875, 6.25);

      // The spare ticks absorb the rounding of summed ticks.
      wait(wild, restTicks - 1, outOfRange);
      expect(wild.state()).toBe("idle");
      wait(wild, 2, outOfRange);
      expect(wild.state()).toBe("hopping");
      expect(wild.facing).toBe("right");

      wait(wild, 18, outOfRange);
      expect(wild.state()).toBe("hopping");
      wait(wild, 4, outOfRange);
      expect(wild.state()).toBe("idle");
      expect(wild.pos.x).toBeCloseTo(landing, 6);
      expect(wild.pos.y).toBeCloseTo(6.25, 6);
    },
  );

  it("ends at the same position for the same seed and ticks", () => {
    const wild = new Wild(HOME, OPEN_ZONE, seededRng(42));
    const same = new Wild(HOME, OPEN_ZONE, seededRng(42));
    const other = new Wild(HOME, OPEN_ZONE, seededRng(43));

    wait(wild, MINUTE / 2, FAR);
    wait(same, MINUTE / 2, FAR);
    wait(other, MINUTE / 2, FAR);

    expect(same.pos).toEqual(wild.pos);
    expect(same.facing).toBe(wild.facing);
    expect(other.pos).not.toEqual(wild.pos);
  });

  it("never stands in a wall in a partly solid zone", () => {
    // The middle cell of the 3 by 3 map, from (1, 1) to (2, 2), is solid. The
    // zone holds every spot where the feet box fits on the map, so hops keep
    // aiming into that cell.
    const walls = new Grid(3, 3);
    walls.setSolid(1, 1, true);
    const zone = new Rect(new Vec(0.375, 0.625), new Vec(2.625, 3));
    const start = new Vec(0.5, 2.875);

    for (let seed = 0; seed < 20; seed++) {
      const wild = new Wild(start, zone, seededRng(seed));
      wild.walls = walls;
      for (let i = 0; i < MINUTE; i++) {
        wild.update(TICK, FAR);

        const { min, max } = wild.box();
        // A box that rests flush against the cell may round a hair into it.
        const inWall =
          max.x > 1 + 1e-9 &&
          min.x < 2 - 1e-9 &&
          max.y > 1 + 1e-9 &&
          min.y < 2 - 1e-9;
        if (inWall || !zone.contains(wild.pos)) {
          expect.fail(
            `seed ${seed}, tick ${i}: in the wall or outside the zone at (${wild.pos.x}, ${wild.pos.y})`,
          );
        }
      }
      expect(wild.pos, `seed ${seed}: got away`).not.toEqual(start);
    }
  });

  it.each<{ name: string; player: Vec; start: Facing; want: Facing }>([
    {
      name: "to the left",
      player: new Vec(4.6875, 6.25),
      start: "right",
      want: "left",
    },
    {
      name: "to the right",
      player: new Vec(7.8125, 6.25),
      start: "left",
      want: "right",
    },
    {
      name: "above",
      player: new Vec(6.25, 4.375),
      start: "down",
      want: "up",
    },
    {
      name: "below",
      player: new Vec(6.25, 8.125),
      start: "up",
      want: "down",
    },
    {
      name: "at the edge of the radius",
      player: new Vec(8.25, 6.25),
      start: "left",
      want: "right",
    },
  ])(
    "stops and faces a player who comes within the notice radius: $name",
    ({ player, start, want }) => {
      const wild = new Wild(HOME, OPEN_ZONE, seededRng(3));
      wild.facing = start;

      // Five seconds is longer than any rest, so a critter that had not
      // noticed the player would have hopped by the end.
      for (let i = 0; i < 5 * 60; i++) {
        wild.update(TICK, player);
        expect(wild.noticing(), `tick ${i}: noticing`).toBe(true);
        expect(wild.pos, `tick ${i}: position`).toEqual(HOME);
        expect(wild.hopHeight(), `tick ${i}: height`).toBe(0);
      }
      expect(wild.facing).toBe(want);
    },
  );

  it("finishes a hop in the air before it notices the player", () => {
    const wild = new Wild(HOME, OPEN_ZONE, seededRng(5));
    // The longest rest is 150 ticks.
    for (let i = 0; i < 200 && wild.state() !== "hopping"; i++) {
      wild.update(TICK, FAR);
    }
    wild.update(TICK, FAR);
    const takeOff = wild.pos;

    // The player steps right next to the critter while it is in the air.
    const player = new Vec(6.25, 6.875);
    let airborne = 0;
    while (airborne < 60 && wild.state() === "hopping") {
      wild.update(TICK, player);
      airborne++;
    }

    expect(airborne).toBeGreaterThanOrEqual(10);
    expect(wild.pos).not.toEqual(takeOff);
    expect(wild.state()).toBe("noticing");
    expect(wild.hopHeight()).toBe(0);
  });

  it("hops again only once the player is beyond the radius plus the margin", () => {
    const wild = new Wild(HOME, OPEN_ZONE, seededRng(9));
    wild.update(TICK, new Vec(8.125, 6.25));
    expect(wild.state()).toBe("noticing");

    // The player walks round to 2.5 below, on the far edge of the margin, and
    // the critter keeps facing them.
    for (let i = 0; i < 10 * 60; i++) {
      wild.update(TICK, new Vec(6.25, 8.75));
      expect(wild.state(), `tick ${i}`).toBe("noticing");
      expect(wild.pos, `tick ${i}`).toEqual(HOME);
    }
    expect(wild.facing).toBe("down");

    // The player is 2.5625 away, just past the margin.
    wild.update(TICK, new Vec(6.25, 8.8125));
    expect(wild.state()).toBe("idle");

    wait(wild, 10 * 60, FAR);
    expect(wild.pos).not.toEqual(HOME);
  });
});
