import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { BristleconeScript } from "./bristlecone";
import type { BristleconeStage } from "./bristlecone";

/** The game time in seconds that the Bristlecone reads; each test moves it on. */
let now: number;
/** The Bristlecone on Explorer. */
let bristlecone: BristleconeScript;

beforeEach(() => {
  now = 0;
  bristlecone = new BristleconeScript(() => now, "explorer");
});

/**
 * Where the Bristlecone stands unless a test moves it. Its middle, where the
 * pinecones leave from, is (6.25, 4.75).
 */
const self = new Vec(6.25, 6.25);
/** A critter 3.75 units to the right of the Bristlecone, in notice range. */
const critter = new Vec(10, 6.25);
/** A critter 3.75 units below the Bristlecone. */
const below = new Vec(6.25, 10);

/** A point up to the rounding of clock times. */
function near(x: number, y: number) {
  return { x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) };
}

/** The hurt-box of the 3 units wide body of a Bristlecone at (x, 6.25). */
function body(x: number) {
  return { min: near(x - 0.9, 3.85), max: near(x + 0.9, 5.65) };
}

/** The box of 0.875 units of a pinecone around (x, y). */
function pinecone(x: number, y: number) {
  return {
    min: near(x - 0.4375, y - 0.4375),
    max: near(x + 0.4375, y + 0.4375),
  };
}

/** The action of a Bristlecone that stands still and hurts with hazards only. */
function still(stage: BristleconeStage, hazards: object[] = []) {
  return { stage, move: near(0, 0), hazards };
}

/** The times from 0 up to and with last, every so many milliseconds. */
function everyMs(ms: number, last: number): number[] {
  const count = Math.round((last * 1000) / ms);
  return Array.from({ length: count + 1 }, (_, i) => (i * ms) / 1000);
}

describe("the Bristlecone's phase script", () => {
  it("comes to each stage at its exact time and loops, vulnerable only while dizzy", () => {
    // Noticed at 0. Roll wind-up 1 s, roll 1.5 s, shed 1 s, dizzy 3 s.
    const want = new Map<number, BristleconeStage>([
      [0, "roll_wind_up"],
      [0.999, "roll_wind_up"],
      [1, "roll"],
      [2.499, "roll"],
      // The step that ends the roll still rolls.
      [2.5, "roll"],
      [2.501, "shed"],
      [3.499, "shed"],
      [3.5, "dizzy"],
      [6.499, "dizzy"],
      [6.5, "roll_wind_up"],
    ]);
    let checked = 0;
    for (now of everyMs(1, 6.5)) {
      const { stage } = bristlecone.step(self, critter);
      const wanted = want.get(now);
      if (wanted === undefined) {
        continue;
      }
      checked++;
      expect(stage, `at ${now} s`).toBe(wanted);
      expect(bristlecone.vulnerable(), `at ${now} s`).toBe(wanted === "dizzy");
    }
    expect(checked).toBe(want.size);
  });

  it("does nothing until the critter is within 6 units", () => {
    const outside = new Vec(12.3125, 6.25);
    for (now of everyMs(100, 10)) {
      expect(bristlecone.step(self, outside), `at ${now} s`).toEqual(
        still("idle"),
      );
    }
    expect(bristlecone.step(self, new Vec(12.25, 6.25)).stage).toBe(
      "roll_wind_up",
    );
  });

  it("neither moves nor hurts during its wind-up and while dizzy", () => {
    const seen = new Set<BristleconeStage>();
    // Two full loops of 6.5 s.
    for (now of everyMs(1, 13)) {
      const action = bristlecone.step(self, critter);
      seen.add(action.stage);
      if (action.stage === "roll_wind_up" || action.stage === "dizzy") {
        expect(action, `at ${now} s`).toEqual(still(action.stage));
      }
    }
    expect([...seen]).toEqual(["roll_wind_up", "roll", "shed", "dizzy"]);
  });

  it("starts afresh in its second round, however coarse the steps", () => {
    for (now of [0, 1.2, 2.7, 3.2, 4]) {
      bristlecone.step(self, critter);
    }
    // The second round began at 6.5 s, now with the critter below.
    now = 6.8;
    expect(bristlecone.step(self, below)).toEqual(still("roll_wind_up"));
    now = 9.3;
    expect(bristlecone.step(self, below)).toEqual({
      stage: "roll",
      move: near(0, 7.5),
      hazards: [body(6.25)],
    });
    // The roll ended at 9 s, so the new pinecones have flown for 0.5 s, up.
    now = 9.5;
    expect(bristlecone.step(self, below).hazards[1]).toEqual(
      pinecone(6.25, 3.34375),
    );
  });
});

describe("the end of the Bristlecone's roll", () => {
  it("sheds three pinecones away from the wall it bumps, and makes it dizzy", () => {
    bristlecone.step(self, critter);
    // The critter steps aside after the wind-up began; the line stays.
    now = 1;
    expect(bristlecone.step(self, below)).toEqual(still("roll", [body(6.25)]));
    now = 1.3;
    expect(bristlecone.step(self, below)).toEqual({
      stage: "roll",
      move: near(1.5, 0),
      hazards: [body(6.25)],
    });
    // The wall leaves room for 0.625 of those 1.5 units.
    const stopped = new Vec(6.875, 6.25);
    expect(bristlecone.blocked()).toEqual(still("shed"));

    // All three leave from the middle of the body, not from the feet.
    expect(bristlecone.step(stopped, critter)).toEqual(
      still("shed", [
        pinecone(6.875, 4.75),
        pinecone(6.875, 4.75),
        pinecone(6.875, 4.75),
      ]),
    );
    // Half a second is 1.40625 units: back to the left, and 30 degrees off
    // that to either side.
    now = 1.8;
    expect(bristlecone.step(stopped, critter)).toEqual(
      still("shed", [
        pinecone(5.657151776, 5.453125),
        pinecone(5.46875, 4.75),
        pinecone(5.657151776, 4.046875),
      ]),
    );

    now = 2.299;
    expect(bristlecone.step(stopped, critter).hazards).toHaveLength(3);
    expect(bristlecone.vulnerable()).toBe(false);
    now = 2.3;
    expect(bristlecone.step(stopped, critter)).toEqual(still("dizzy"));
    expect(bristlecone.vulnerable()).toBe(true);
    now = 5.299;
    expect(bristlecone.step(stopped, critter).stage).toBe("dizzy");
    now = 5.3;
    expect(bristlecone.step(stopped, critter).stage).toBe("roll_wind_up");
  });

  it("sheds three pinecones and makes it dizzy without a wall too, after 1.5 s", () => {
    bristlecone.step(self, below);
    now = 2.5;
    expect(bristlecone.step(self, below)).toEqual({
      stage: "roll",
      move: near(0, 7.5),
      hazards: [body(6.25)],
    });
    // It rolled down, so they fly up.
    now = 3;
    expect(bristlecone.step(self, below)).toEqual(
      still("shed", [
        pinecone(5.546875, 3.532151776),
        pinecone(6.25, 3.34375),
        pinecone(6.953125, 3.532151776),
      ]),
    );
    now = 3.5;
    expect(bristlecone.step(self, below)).toEqual(still("dizzy"));
    expect(bristlecone.vulnerable()).toBe(true);
  });

  it("starts the shed at the end of the roll when the wall stops its last step", () => {
    bristlecone.step(self, critter);
    // The roll ended at 2.5 s, between two steps.
    now = 2.8;
    expect(bristlecone.step(self, critter).stage).toBe("roll");
    expect(bristlecone.blocked()).toEqual(still("shed"));

    now = 3.499;
    expect(bristlecone.step(self, critter).stage).toBe("shed");
    now = 3.5;
    expect(bristlecone.step(self, critter).stage).toBe("dizzy");
  });
});

it("winds up a full roll from the moment the Bristlecone is woken while dizzy", () => {
  // Noticed at 0: it is dizzy from 3.5 s to 6.5 s.
  for (now of everyMs(100, 4)) {
    bristlecone.step(self, critter);
  }
  expect(bristlecone.vulnerable()).toBe(true);

  bristlecone.wake();
  expect(bristlecone.vulnerable()).toBe(false);
  expect(bristlecone.step(self, critter).stage).toBe("roll_wind_up");
  now = 4.999;
  expect(bristlecone.step(self, critter).stage).toBe("roll_wind_up");
  now = 5;
  expect(bristlecone.step(self, critter).stage).toBe("roll");
});

it.each([
  { preset: "explorer", rolled: 7.5, flown: 1.40625 },
  { preset: "little-explorer", rolled: 4.6875, flown: 0.9375 },
] as const)(
  "rolls $rolled units and its pinecones fly $flown units in half a second on $preset, with the same stage times",
  ({ preset, rolled, flown }) => {
    bristlecone = new BristleconeScript(() => now, preset);
    const stages: readonly [number, BristleconeStage][] = [
      [0, "roll_wind_up"],
      [0.999, "roll_wind_up"],
      [1, "roll"],
      [2.5, "roll"],
      [2.501, "shed"],
      [3, "shed"],
      [3.5, "dizzy"],
      [6.499, "dizzy"],
      [6.5, "roll_wind_up"],
    ];
    let total = 0;
    for (const [at, stage] of stages) {
      now = at;
      const action = bristlecone.step(self, critter);
      expect(action.stage, `at ${at} s`).toBe(stage);
      total += action.move.len();
      if (at === 3) {
        // The middle one flies straight back.
        expect(action.hazards[1]).toEqual(pinecone(6.25 - flown, 4.75));
      }
    }
    expect(total).toBeCloseTo(rolled, 9);
  },
);
