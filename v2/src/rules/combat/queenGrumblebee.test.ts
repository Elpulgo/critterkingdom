import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { QueenScript } from "./queenGrumblebee";
import type { QueenStage } from "./queenGrumblebee";

/** The game time in seconds that the Queen reads; each test moves it on. */
let now: number;
/** The Queen on Explorer. */
let queen: QueenScript;

beforeEach(() => {
  now = 0;
  queen = new QueenScript(() => now, "explorer");
});

/**
 * Where the Queen stands unless a test moves her. Her middle, where the blobs
 * leave from, is (6.25, 4.75).
 */
const self = new Vec(6.25, 6.25);
/** A critter 3.75 units to the right of the Queen's feet, in notice range. */
const critter = new Vec(10, 6.25);
/** A critter 3.75 units to the right of the Queen's middle. */
const rightOfMiddle = new Vec(10, 4.75);
/** A critter 3.75 units to the left of the Queen's middle. */
const leftOfMiddle = new Vec(2.5, 4.75);

/** A point up to the rounding of clock times. */
function near(x: number, y: number) {
  return { x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) };
}

/** The hurt-box of the 3 units wide body of a Queen at (x, y). */
function body(x: number, y: number) {
  return { min: near(x - 0.9, y - 2.4), max: near(x + 0.9, y - 0.6) };
}

/** The box of 0.875 units of a honey-blob around (x, y). */
function blob(x: number, y: number) {
  return {
    min: near(x - 0.4375, y - 0.4375),
    max: near(x + 0.4375, y + 0.4375),
  };
}

/** The action of a Queen that stays in place and hurts with hazards only. */
function still(stage: QueenStage, hazards: object[] = []) {
  return { stage, move: near(0, 0), hazards };
}

/** The times from 0 up to and with last, every so many milliseconds. */
function everyMs(ms: number, last: number): number[] {
  const count = Math.round((last * 1000) / ms);
  return Array.from({ length: count + 1 }, (_, i) => (i * ms) / 1000);
}

describe("the Queen's phase script", () => {
  it("comes to each stage at its exact time and loops, vulnerable only while she rests", () => {
    // Noticed at 0. Fly wind-up 1 s, pass 1.5 s, spit wind-up 1 s, a spit of
    // three blobs 0.5 s apart that each fly 3 s, rest 3 s.
    const want = new Map<number, QueenStage>([
      [0, "fly_wind_up"],
      [0.999, "fly_wind_up"],
      [1, "fly"],
      [2.499, "fly"],
      // The step that ends the pass still flies.
      [2.5, "fly"],
      [2.501, "spit_wind_up"],
      [3.499, "spit_wind_up"],
      [3.5, "spit"],
      [7.499, "spit"],
      [7.5, "rest"],
      [10.499, "rest"],
      [10.5, "fly_wind_up"],
    ]);
    let checked = 0;
    for (now of everyMs(1, 10.5)) {
      const { stage } = queen.step(self, critter);
      const wanted = want.get(now);
      if (wanted === undefined) {
        continue;
      }
      checked++;
      expect(stage, `at ${now} s`).toBe(wanted);
      expect(queen.vulnerable(), `at ${now} s`).toBe(wanted === "rest");
    }
    expect(checked).toBe(want.size);
  });

  it("does nothing until the critter is within 6 units", () => {
    const outside = new Vec(12.3125, 6.25);
    for (now of everyMs(100, 10)) {
      expect(queen.step(self, outside), `at ${now} s`).toEqual(still("idle"));
    }
    expect(queen.step(self, new Vec(12.25, 6.25)).stage).toBe("fly_wind_up");
  });

  it("neither moves nor hurts during her wind-ups and her rest", () => {
    const seen = new Set<QueenStage>();
    // Two full loops of 10.5 s.
    for (now of everyMs(1, 21)) {
      const action = queen.step(self, critter);
      seen.add(action.stage);
      if (action.stage !== "fly" && action.stage !== "spit") {
        expect(action, `at ${now} s`).toEqual(still(action.stage));
      }
    }
    expect([...seen]).toEqual([
      "fly_wind_up",
      "fly",
      "spit_wind_up",
      "spit",
      "rest",
    ]);
  });

  it("picks a new line, flies as far and spits three new blobs after a round cut short by a wall", () => {
    queen.step(self, critter);
    // The wall stops her at the widest point of a sway.
    now = 1.125;
    queen.step(self, critter);
    queen.blocked();
    for (now of [2.2, 4, 7]) {
      queen.step(self, critter);
    }
    // The second round began at 9.125 s, now with the critter to the left.
    const left = new Vec(2.5, 6.25);
    now = 9.4;
    expect(queen.step(self, left)).toEqual(still("fly_wind_up"));
    now = 11.7;
    expect(queen.step(self, left)).toEqual({
      stage: "fly",
      move: near(-6.5625, 0),
      hazards: [body(6.25, 6.25)],
    });
    // The blobs left at 12.625, 13.125 and 13.625 s.
    now = 14.125;
    expect(queen.step(self, leftOfMiddle)).toEqual(
      still("spit", [
        blob(2.03125, 4.75),
        blob(3.4375, 4.75),
        blob(4.84375, 4.75),
      ]),
    );
  });
});

describe("the Queen's pass", () => {
  // A quarter of a sway takes 0.125 s, in which she comes 0.546875 units
  // forward. The points are where she is by then, seen from where she began.
  it.each([
    {
      line: "to the right in fine steps",
      target: critter,
      times: everyMs(1, 2.5),
      points: [
        [1, 0, 0],
        [1.125, 0.546875, 1],
        [1.375, 1.640625, -1],
        [1.5, 2.1875, 0],
        [2.125, 4.921875, 1],
        [2.5, 6.5625, 0],
      ],
    },
    {
      // Along (0.6, -0.8), so to the sides along (0.8, 0.6).
      line: "up and to the right in coarse steps",
      target: new Vec(9.25, 2.25),
      times: [0, 0.7, 1.125, 1.375, 2.5],
      points: [
        [1.125, 1.128125, 0.1625],
        [1.375, 0.184375, -1.9125],
        [2.5, 3.9375, -5.25],
      ],
    },
  ])(
    "sways 1 unit to both sides of the line picked at the wind-up, $line",
    ({ target, times, points }) => {
      const want = new Map(points.map(([at, x, y]) => [at, { x, y }]));
      let pos = self;
      let checked = 0;
      for (now of times) {
        // The critter runs off once the wind-up has begun.
        const action = queen.step(pos, now === 0 ? target : new Vec(3, 9));
        if (now >= 1) {
          expect(action.stage, `at ${now} s`).toBe("fly");
          expect(action.hazards, `at ${now} s`).toEqual([body(pos.x, pos.y)]);
        }
        pos = pos.add(action.move);
        const wanted = want.get(now);
        if (wanted) {
          checked++;
          expect(pos.sub(self), `at ${now} s`).toEqual(
            near(wanted.x, wanted.y),
          );
        }
      }
      expect(checked).toBe(want.size);
    },
  );

  it("stops at a wall and winds up the spit from then", () => {
    queen.step(self, critter);
    now = 1;
    expect(queen.step(self, critter)).toEqual(still("fly", [body(6.25, 6.25)]));
    now = 1.25;
    expect(queen.step(self, critter).move).toEqual(near(1.09375, 0));
    // The wall leaves room for 0.625 of those 1.09375 units.
    const stopped = new Vec(6.875, 6.25);
    expect(queen.blocked()).toEqual(still("spit_wind_up"));

    now = 2.249;
    expect(queen.step(stopped, critter)).toEqual(still("spit_wind_up"));
    now = 2.25;
    expect(queen.step(stopped, critter)).toEqual(
      still("spit", [blob(6.875, 4.75)]),
    );
  });

  it("winds up the spit from the end of the pass when the wall stops its last step", () => {
    queen.step(self, critter);
    // The pass ended at 2.5 s, between two steps.
    now = 2.8;
    expect(queen.step(self, critter).stage).toBe("fly");
    expect(queen.blocked()).toEqual(still("spit_wind_up"));

    now = 3.499;
    expect(queen.step(self, critter).stage).toBe("spit_wind_up");
    now = 3.5;
    expect(queen.step(self, critter).stage).toBe("spit");
  });
});

it("spits three honey-blobs to where the critter was at each launch, which vanish after 3 s", () => {
  // The blobs leave at 3.5, 4 and 4.5 s. The critter stands to the right of the
  // Queen's middle, then below it, then to the left.
  const critterAt = (at: number) => {
    if (at < 4) {
      return rightOfMiddle;
    }
    return at < 4.5 ? new Vec(6.25, 8.5) : leftOfMiddle;
  };
  const want = new Map<number, object>([
    [
      5.5,
      still("spit", [
        blob(11.875, 4.75),
        blob(6.25, 8.96875),
        blob(3.4375, 4.75),
      ]),
    ],
    // The first has flown its 3 s.
    [6.5, still("spit", [blob(6.25, 11.78125), blob(0.625, 4.75)])],
    [7.4, still("spit", [blob(-1.90625, 4.75)])],
    [7.5, still("rest")],
  ]);
  let checked = 0;
  for (now of everyMs(10, 7.5)) {
    const action = queen.step(self, critterAt(now));
    const wanted = want.get(now);
    if (wanted) {
      checked++;
      expect(action, `at ${now} s`).toEqual(wanted);
    }
  }
  expect(checked).toBe(want.size);
});

it("winds up a full pass from the moment the Queen is woken while she rests, and only then", () => {
  // Noticed at 0: she rests from 7.5 s to 10.5 s.
  for (now of everyMs(100, 7.4)) {
    queen.step(self, critter);
    queen.wake();
  }
  now = 8;
  expect(queen.step(self, critter).stage).toBe("rest");
  expect(queen.vulnerable()).toBe(true);

  queen.wake();
  expect(queen.vulnerable()).toBe(false);
  expect(queen.step(self, critter).stage).toBe("fly_wind_up");
  now = 8.999;
  expect(queen.step(self, critter).stage).toBe("fly_wind_up");
  now = 9;
  expect(queen.step(self, critter).stage).toBe("fly");
});

it.each([
  { preset: "explorer", forward: 6.5625, flown: 2.8125 },
  { preset: "little-explorer", forward: 4.21875, flown: 1.875 },
] as const)(
  "comes $forward units forward in a pass and her blobs fly $flown units a second on $preset, with the same stage times",
  ({ preset, forward, flown }) => {
    queen = new QueenScript(() => now, preset);
    const stages: readonly [number, QueenStage][] = [
      [0, "fly_wind_up"],
      [0.999, "fly_wind_up"],
      [1, "fly"],
      // Three whole sways after the start, so she is back on her line.
      [2.5, "fly"],
      [2.501, "spit_wind_up"],
      [3.5, "spit"],
      [4.5, "spit"],
      [7.499, "spit"],
      [7.5, "rest"],
      [10.499, "rest"],
      [10.5, "fly_wind_up"],
    ];
    let total = 0;
    for (const [at, stage] of stages) {
      now = at;
      const action = queen.step(self, rightOfMiddle);
      expect(action.stage, `at ${at} s`).toBe(stage);
      total += action.move.len();
      if (at === 4.5) {
        // The first blob left 1 s ago.
        expect(action.hazards[0]).toEqual(blob(6.25 + flown, 4.75));
      }
    }
    expect(total).toBeCloseTo(forward, 9);
  },
);
