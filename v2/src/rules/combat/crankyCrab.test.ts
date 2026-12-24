import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { CrabScript } from "./crankyCrab";
import type { CrabStage } from "./crankyCrab";

/** The game time in seconds that the Crab reads; each test moves it on. */
let now: number;
/** The Crab on Explorer. */
let crab: CrabScript;

beforeEach(() => {
  now = 0;
  crab = new CrabScript(() => now, "explorer");
});

/**
 * Where the Crab stands unless a test moves it. Its middle, where the bubbles
 * leave from, is (6.25, 4.75).
 */
const self = new Vec(6.25, 6.25);
/** A critter 3.75 units to the right of the Crab's middle, in notice range. */
const critter = new Vec(10, 4.75);
/** A critter 3.75 units to the left of the Crab's middle. */
const left = new Vec(2.5, 4.75);

/** A point up to the rounding of clock times. */
function near(x: number, y: number) {
  return { x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) };
}

/** The hurt-box of the 3 units wide body of a Crab at (6.25, 6.25). */
const body = { min: near(5.35, 3.85), max: near(7.15, 5.65) };

/** The box of 0.875 units of a bubble around (x, y). */
function bubble(x: number, y: number) {
  return {
    min: near(x - 0.4375, y - 0.4375),
    max: near(x + 0.4375, y + 0.4375),
  };
}

/** The action of a Crab that stands still and hurts with hazards only. */
function still(stage: CrabStage, hazards: object[] = []) {
  return { stage, move: near(0, 0), hazards };
}

/** The times from 0 up to and with last, every so many milliseconds. */
function everyMs(ms: number, last: number): number[] {
  const count = Math.round((last * 1000) / ms);
  return Array.from({ length: count + 1 }, (_, i) => (i * ms) / 1000);
}

describe("the Crab's phase script", () => {
  it("comes to each stage at its exact time and loops, vulnerable only while tired", () => {
    // Noticed at 0. Scuttle wind-up 1 s, scuttle 1.5 s, bubble wind-up 1 s, a
    // spit of three bubbles 0.5 s apart that each fly 3 s, tired 3 s.
    const want = new Map<number, CrabStage>([
      [0, "scuttle_wind_up"],
      [0.999, "scuttle_wind_up"],
      [1, "scuttle"],
      [2.499, "scuttle"],
      // The step that ends the scuttle still scuttles.
      [2.5, "scuttle"],
      [2.501, "bubble_wind_up"],
      [3.499, "bubble_wind_up"],
      [3.5, "bubble_spit"],
      [7.499, "bubble_spit"],
      [7.5, "tired"],
      [10.499, "tired"],
      [10.5, "scuttle_wind_up"],
    ]);
    let checked = 0;
    for (now of everyMs(1, 10.5)) {
      const { stage } = crab.step(self, critter);
      const wanted = want.get(now);
      if (wanted === undefined) {
        continue;
      }
      checked++;
      expect(stage, `at ${now} s`).toBe(wanted);
      expect(crab.vulnerable(), `at ${now} s`).toBe(wanted === "tired");
    }
    expect(checked).toBe(want.size);
  });

  it("does nothing until the critter is within 6 units", () => {
    const outside = new Vec(12.3125, 6.25);
    for (now of everyMs(100, 10)) {
      expect(crab.step(self, outside), `at ${now} s`).toEqual(still("idle"));
    }
    expect(crab.step(self, new Vec(12.25, 6.25)).stage).toBe("scuttle_wind_up");
  });

  it("neither moves nor hurts during its wind-ups and while tired", () => {
    const seen = new Set<CrabStage>();
    // Two full loops of 10.5 s.
    for (now of everyMs(1, 21)) {
      const action = crab.step(self, critter);
      seen.add(action.stage);
      if (action.stage !== "scuttle" && action.stage !== "bubble_spit") {
        expect(action, `at ${now} s`).toEqual(still(action.stage));
      }
    }
    expect([...seen]).toEqual([
      "scuttle_wind_up",
      "scuttle",
      "bubble_wind_up",
      "bubble_spit",
      "tired",
    ]);
  });

  it("picks a new side and spits three new bubbles in its second round, however coarse the steps", () => {
    for (now of [0, 1.2, 2.7, 4.6, 8]) {
      crab.step(self, critter);
    }
    // The second round began at 10.5 s, now with the critter to the left.
    now = 10.8;
    expect(crab.step(self, left)).toEqual(still("scuttle_wind_up"));
    now = 13.3;
    expect(crab.step(self, left)).toEqual({
      stage: "scuttle",
      move: near(-7.5, 0),
      hazards: [body],
    });
    // The bubbles left at 14, 14.5 and 15 s.
    now = 15.5;
    expect(crab.step(self, left)).toEqual(
      still("bubble_spit", [
        bubble(2.03125, 4.75),
        bubble(3.4375, 4.75),
        bubble(4.84375, 4.75),
      ]),
    );
  });
});

describe("the Crab's scuttle", () => {
  it.each([
    { where: "to the right", target: new Vec(10, 6.25), x: 0.5 },
    { where: "to the left", target: new Vec(2.5, 6.25), x: -0.5 },
    { where: "above and to the right", target: new Vec(8.75, 3.75), x: 0.5 },
    { where: "below and to the left", target: new Vec(3.75, 10), x: -0.5 },
    // A tie goes right.
    { where: "exactly above", target: new Vec(6.25, 1.25), x: 0.5 },
  ])("moves only along x, to the side of a critter $where", ({ target, x }) => {
    crab.step(self, target);
    now = 1.1;
    const { stage, move } = crab.step(self, target);
    expect(stage).toBe("scuttle");
    expect(move.x).toBeCloseTo(x, 9);
    expect(move.y).toBe(0);
  });

  it("keeps its side when the critter runs past the Crab after the wind-up began", () => {
    crab.step(self, critter);
    now = 0.5;
    crab.step(self, left);
    now = 1.3;
    expect(crab.step(self, left)).toEqual({
      stage: "scuttle",
      move: near(1.5, 0),
      hazards: [body],
    });
  });

  it("stops at a wall and winds up the spit from then", () => {
    crab.step(self, critter);
    now = 1;
    expect(crab.step(self, critter)).toEqual(still("scuttle", [body]));
    now = 1.3;
    expect(crab.step(self, critter).move).toEqual(near(1.5, 0));
    // The wall leaves room for 0.625 of those 1.5 units.
    const stopped = new Vec(6.875, 6.25);
    expect(crab.blocked()).toEqual(still("bubble_wind_up"));

    now = 2.299;
    expect(crab.step(stopped, critter)).toEqual(still("bubble_wind_up"));
    now = 2.3;
    expect(crab.step(stopped, critter)).toEqual(
      still("bubble_spit", [bubble(6.875, 4.75)]),
    );
  });

  it("winds up the spit from the end of the scuttle when the wall stops its last step", () => {
    crab.step(self, critter);
    // The scuttle ended at 2.5 s, between two steps.
    now = 2.8;
    expect(crab.step(self, critter).stage).toBe("scuttle");
    expect(crab.blocked()).toEqual(still("bubble_wind_up"));

    now = 3.499;
    expect(crab.step(self, critter).stage).toBe("bubble_wind_up");
    now = 3.5;
    expect(crab.step(self, critter).stage).toBe("bubble_spit");
  });
});

it("spits three bubbles to where the critter was at each launch, which vanish after 3 s", () => {
  // The bubbles leave at 3.5, 4 and 4.5 s. The critter stands to the right of
  // the Crab's middle, then below it, then to the left.
  const critterAt = (at: number) => {
    if (at < 4) {
      return critter;
    }
    return at < 4.5 ? new Vec(6.25, 8.5) : left;
  };
  const want = new Map<number, object>([
    [
      5.5,
      still("bubble_spit", [
        bubble(11.875, 4.75),
        bubble(6.25, 8.96875),
        bubble(3.4375, 4.75),
      ]),
    ],
    // The first has flown its 3 s.
    [6.5, still("bubble_spit", [bubble(6.25, 11.78125), bubble(0.625, 4.75)])],
    [7.4, still("bubble_spit", [bubble(-1.90625, 4.75)])],
    [7.5, still("tired")],
  ]);
  let checked = 0;
  for (now of everyMs(10, 7.5)) {
    const action = crab.step(self, critterAt(now));
    const wanted = want.get(now);
    if (wanted) {
      checked++;
      expect(action, `at ${now} s`).toEqual(wanted);
    }
  }
  expect(checked).toBe(want.size);
});

it("winds up a full scuttle from the moment the Crab is woken while tired, and only then", () => {
  // Noticed at 0: it is tired from 7.5 s to 10.5 s.
  for (now of everyMs(100, 7.4)) {
    crab.step(self, critter);
    crab.wake();
  }
  now = 8;
  expect(crab.step(self, critter).stage).toBe("tired");
  expect(crab.vulnerable()).toBe(true);

  crab.wake();
  expect(crab.vulnerable()).toBe(false);
  expect(crab.step(self, critter).stage).toBe("scuttle_wind_up");
  now = 8.999;
  expect(crab.step(self, critter).stage).toBe("scuttle_wind_up");
  now = 9;
  expect(crab.step(self, critter).stage).toBe("scuttle");
});

it.each([
  { preset: "explorer", scuttled: 7.5, flown: 2.8125 },
  { preset: "little-explorer", scuttled: 4.6875, flown: 1.875 },
] as const)(
  "scuttles $scuttled units and its bubbles fly $flown units a second on $preset, with the same stage times",
  ({ preset, scuttled, flown }) => {
    crab = new CrabScript(() => now, preset);
    const stages: readonly [number, CrabStage][] = [
      [0, "scuttle_wind_up"],
      [0.999, "scuttle_wind_up"],
      [1, "scuttle"],
      [2.5, "scuttle"],
      [2.501, "bubble_wind_up"],
      [3.5, "bubble_spit"],
      [4.5, "bubble_spit"],
      [7.499, "bubble_spit"],
      [7.5, "tired"],
      [10.499, "tired"],
      [10.5, "scuttle_wind_up"],
    ];
    let total = 0;
    for (const [at, stage] of stages) {
      now = at;
      const action = crab.step(self, critter);
      expect(action.stage, `at ${at} s`).toBe(stage);
      total += action.move.len();
      if (at === 4.5) {
        // The first bubble left 1 s ago.
        expect(action.hazards[0]).toEqual(bubble(6.25 + flown, 4.75));
      }
    }
    expect(total).toBeCloseTo(scuttled, 9);
  },
);
