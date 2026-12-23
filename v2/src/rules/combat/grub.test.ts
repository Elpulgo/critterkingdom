import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { MIN_TELEGRAPH_SECONDS } from "./enemies";
import { GrubScript } from "./grub";
import type { GrubStage } from "./grub";

/** The game time in seconds that the Grub reads; each test moves it on. */
let now: number;
/** The Grub on Explorer. */
let grub: GrubScript;

beforeEach(() => {
  now = 0;
  grub = new GrubScript(() => now, "explorer");
});

/**
 * Where the Grub stands unless a test moves it. Its middle, where the blobs
 * leave from, is (6.25, 5.25).
 */
const self = new Vec(6.25, 6.25);
/** A critter 3.75 units to the right of the Grub's middle, in notice range. */
const critter = new Vec(10, 5.25);
/** A critter out of the notice range. */
const far = new Vec(18.75, 6.25);

/** A point up to the rounding of clock times. */
function near(x: number, y: number) {
  return { x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) };
}

/** The hurt-box of the 2 units wide body of a Grub that stands at (x, 6.25). */
function body(x: number) {
  return { min: near(x - 0.6, 4.65), max: near(x + 0.6, 5.85) };
}

/** The box of 0.875 units of a blob around (x, y). */
function blob(x: number, y: number) {
  return {
    min: near(x - 0.4375, y - 0.4375),
    max: near(x + 0.4375, y + 0.4375),
  };
}

/** The times from 0 up to and with last, every so many milliseconds. */
function everyMs(ms: number, last: number): number[] {
  const count = Math.round((last * 1000) / ms);
  return Array.from({ length: count + 1 }, (_, i) => (i * ms) / 1000);
}

describe("the Grub's phase script", () => {
  // Noticed at 1 s. Roll wind-up 1 s, roll 1.5 s, spit wind-up 1 s, a spit of
  // three blobs 0.5 s apart that each fly 3 s, sulk 3 s.
  const checkpoints: readonly [number, GrubStage][] = [
    [0.999, "idle"],
    [1, "roll_wind_up"],
    [1.999, "roll_wind_up"],
    [2, "roll"],
    [3.499, "roll"],
    // The step that ends the roll still rolls.
    [3.5, "roll"],
    [3.501, "spit_wind_up"],
    [4.499, "spit_wind_up"],
    [4.5, "spit"],
    [8.499, "spit"],
    [8.5, "sulk"],
    [11.499, "sulk"],
    [11.5, "roll_wind_up"],
    [12.499, "roll_wind_up"],
    [12.5, "roll"],
  ];

  it.each<{
    steps: string;
    times: readonly number[];
    stages: readonly (readonly [number, GrubStage])[];
  }>([
    {
      steps: "every millisecond",
      times: everyMs(1, 12.5),
      stages: checkpoints,
    },
    {
      steps: "only at the checkpoints",
      times: checkpoints.map(([at]) => at),
      stages: checkpoints,
    },
    {
      steps: "in big jumps",
      times: [1, 2.6, 3.7, 4.5, 9, 11.8, 12.5],
      stages: [
        [1, "roll_wind_up"],
        [2.6, "roll"],
        // The step that ends the roll, which was over at 3.5 s.
        [3.7, "roll"],
        [4.5, "spit"],
        [9, "sulk"],
        // It began at 11.5 s, so it ends at 12.5 s.
        [11.8, "roll_wind_up"],
        [12.5, "roll"],
      ],
    },
  ])(
    "comes to each stage at its exact time and loops, stepped $steps",
    ({ times, stages }) => {
      const want = new Map(stages);
      let checked = 0;
      for (const at of times) {
        now = at;
        const { stage } = grub.step(self, at < 1 ? far : critter);
        const wanted = want.get(at);
        if (wanted === undefined) {
          continue;
        }
        checked++;
        expect(stage, `at ${at} s`).toBe(wanted);
        expect(grub.vulnerable(), `at ${at} s`).toBe(wanted === "sulk");
      }
      expect(checked).toBe(stages.length);
    },
  );

  it("picks a new line, rolls as far and spits three new blobs in its second round", () => {
    for (now of [0, 1, 2.5, 3.5, 4.5]) {
      grub.step(self, critter);
    }
    // The second round starts at 10.5 s, with the critter below the Grub.
    const below = new Vec(6.25, 10);
    now = 10.5;
    expect(grub.step(self, below).stage).toBe("roll_wind_up");
    now = 13;
    expect(grub.step(self, below)).toMatchObject({
      stage: "roll",
      move: near(0, 7.5),
    });
    // The blobs left at 14, 14.5 and 15 s.
    now = 15.5;
    expect(grub.step(self, below)).toMatchObject({
      stage: "spit",
      hazards: [blob(6.25, 9.46875), blob(6.25, 8.0625), blob(6.25, 6.65625)],
    });
  });

  it("does nothing until the critter is within 6 units", () => {
    const outside = new Vec(12.3125, 6.25);
    for (now of everyMs(100, 10)) {
      expect(grub.step(self, outside), `at ${now} s`).toEqual({
        stage: "idle",
        move: near(0, 0),
        hazards: [],
      });
    }
    expect(grub.step(self, new Vec(12.25, 6.25)).stage).toBe("roll_wind_up");
  });

  it("hurts nothing during its wind-ups and its sulk, and winds up long enough to see", () => {
    const windUps: { stage: GrubStage; seconds: number }[] = [];
    let previous: GrubStage = "idle";
    let began = 0;
    // Two full loops of 10.5 s.
    for (now of everyMs(1, 21)) {
      const { stage, move, hazards } = grub.step(self, critter);
      if (stage !== "roll" && stage !== "spit") {
        expect({ move, hazards }, `at ${now} s in ${stage}`).toEqual({
          move: near(0, 0),
          hazards: [],
        });
      }
      if (stage !== previous) {
        if (previous === "roll_wind_up" || previous === "spit_wind_up") {
          windUps.push({ stage: previous, seconds: now - began });
        }
        previous = stage;
        began = now;
      }
    }
    expect(windUps.map(({ stage }) => stage)).toEqual([
      "roll_wind_up",
      "spit_wind_up",
      "roll_wind_up",
      "spit_wind_up",
    ]);
    for (const { stage, seconds } of windUps) {
      expect(seconds, stage).toBeGreaterThanOrEqual(MIN_TELEGRAPH_SECONDS);
    }
  });
});

describe("the Grub's roll", () => {
  /** Steps the Grub at (x, 6.25) at the time at; the critter is off by (dx, dy). */
  function stepAt(at: number, x: number, dx: number, dy: number) {
    now = at;
    return grub.step(new Vec(x, 6.25), new Vec(x + dx, 6.25 + dy));
  }

  /** The action of a Grub that stands still and hurts with hazards only. */
  function still(stage: GrubStage, hazards: object[] = []) {
    return { stage, move: near(0, 0), hazards };
  }

  it("runs 1.5 s at 5 units a second along the line picked at the wind-up", () => {
    expect(stepAt(0, 6.25, 3.75, 0)).toEqual(still("roll_wind_up"));
    // The critter goes below the Grub; the line stays to the right.
    expect(stepAt(0.999, 6.25, 0, 5)).toEqual(still("roll_wind_up"));
    expect(stepAt(1, 6.25, 0, 5)).toEqual(still("roll", [body(6.25)]));
    expect(stepAt(1.5, 6.25, 0, 5)).toEqual({
      stage: "roll",
      move: near(2.5, 0),
      hazards: [body(6.25)],
    });
    expect(stepAt(2.5, 8.75, 0, 5)).toEqual({
      stage: "roll",
      move: near(5, 0),
      hazards: [body(8.75)],
    });
    expect(stepAt(2.501, 13.75, 0, 5)).toEqual(still("spit_wind_up"));
    expect(stepAt(3.499, 13.75, 0, 5)).toEqual(still("spit_wind_up"));
    expect(stepAt(3.5, 13.75, 6.25, -1)).toEqual(
      still("spit", [blob(13.75, 5.25)]),
    );
  });

  it("stops at a wall and winds up the spit from then", () => {
    stepAt(0, 6.25, 3.75, 0);
    stepAt(1, 6.25, 0, 5);
    expect(stepAt(1.5, 6.25, 0, 5).move).toEqual(near(2.5, 0));
    // The wall leaves room for 0.625 of this 1 unit.
    expect(stepAt(1.7, 8.75, 0, 5).move).toEqual(near(1, 0));
    expect(grub.blocked()).toEqual(still("spit_wind_up"));

    expect(stepAt(1.8, 9.375, 0, 5)).toEqual(still("spit_wind_up"));
    expect(stepAt(2.699, 9.375, 0, 5)).toEqual(still("spit_wind_up"));
    expect(stepAt(2.7, 9.375, 6.25, -1)).toEqual(
      still("spit", [blob(9.375, 5.25)]),
    );
  });

  it("winds up the spit from the end of the roll when the wall stops its last step", () => {
    stepAt(0, 6.25, 3.75, 0);
    // The roll ended at 2.5 s, between two steps.
    expect(stepAt(2.8, 6.25, 3.75, 0).stage).toBe("roll");
    expect(grub.blocked()).toEqual(still("spit_wind_up"));

    expect(stepAt(3.499, 6.25, 3.75, 0).stage).toBe("spit_wind_up");
    expect(stepAt(3.5, 6.25, 3.75, 0).stage).toBe("spit");
  });
});

describe("the Grub's blobs", () => {
  // Noticed at 0: the blobs leave at 3.5, 4 and 4.5 s. The critter stands to
  // the right of the Grub's middle, then below it, then to the left.
  function critterAt(at: number): Vec {
    if (at < 4) {
      return critter;
    }
    return at < 4.5 ? new Vec(6.25, 9) : new Vec(2.5, 5.25);
  }

  it.each([
    { steps: "fine", times: everyMs(10, 7.5) },
    {
      steps: "coarse",
      times: [0, 1.2, 2.6, 3.6, 4.2, 4.7, 5.5, 6.4, 6.5, 7.4, 7.5],
    },
  ])(
    "fly to where the critter was at their launch and vanish after 3 s, in $steps steps",
    ({ times }) => {
      const want = new Map<number, object>([
        [
          5.5,
          {
            stage: "spit",
            hazards: [
              blob(11.875, 5.25),
              blob(6.25, 9.46875),
              blob(3.4375, 5.25),
            ],
          },
        ],
        [
          6.4,
          {
            stage: "spit",
            hazards: [
              blob(14.40625, 5.25),
              blob(6.25, 12),
              blob(0.90625, 5.25),
            ],
          },
        ],
        // The first has flown its 3 s.
        [
          6.5,
          {
            stage: "spit",
            hazards: [blob(6.25, 12.28125), blob(0.625, 5.25)],
          },
        ],
        [7.4, { stage: "spit", hazards: [blob(-1.90625, 5.25)] }],
        [7.5, { stage: "sulk", hazards: [] }],
      ]);
      let checked = 0;
      for (now of times) {
        const { stage, hazards } = grub.step(self, critterAt(now));
        const wanted = want.get(now);
        if (wanted) {
          checked++;
          expect({ stage, hazards }, `at ${now} s`).toEqual(wanted);
        }
      }
      expect(checked).toBe(want.size);
    },
  );
});

describe("waking the Grub", () => {
  it("ends its sulk and starts a full wind-up from that moment", () => {
    // Noticed at 0: the sulk lasts from 7.5 s to 10.5 s.
    for (now of everyMs(100, 8.2)) {
      grub.step(self, critter);
    }
    expect(grub.vulnerable()).toBe(true);

    grub.wake();
    expect(grub.vulnerable()).toBe(false);
    expect(grub.step(self, critter).stage).toBe("roll_wind_up");
    now = 9.199;
    expect(grub.step(self, critter).stage).toBe("roll_wind_up");
    now = 9.2;
    expect(grub.step(self, critter).stage).toBe("roll");
  });

  it.each<{ stage: GrubStage; at: number; next: GrubStage; nextAt: number }>([
    { stage: "roll_wind_up", at: 0.5, next: "roll", nextAt: 1 },
    { stage: "roll", at: 1.2, next: "spit_wind_up", nextAt: 2.501 },
    { stage: "spit_wind_up", at: 3, next: "spit", nextAt: 3.5 },
    { stage: "spit", at: 5, next: "sulk", nextAt: 7.5 },
  ])("changes nothing during its $stage", ({ stage, at, next, nextAt }) => {
    grub.step(self, critter);
    now = at;
    grub.step(self, critter);

    grub.wake();
    expect(grub.step(self, critter).stage).toBe(stage);
    now = nextAt - 0.001;
    grub.step(self, critter);
    now = nextAt;
    expect(grub.step(self, critter).stage).toBe(next);
  });
});

describe("the Grub on each preset", () => {
  it.each([
    { preset: "explorer", rolled: 7.5, flown: 2.8125 },
    { preset: "little-explorer", rolled: 4.6875, flown: 1.875 },
  ] as const)(
    "rolls $rolled units and spits blobs $flown units a second on $preset, with the same stage times",
    ({ preset, rolled, flown }) => {
      grub = new GrubScript(() => now, preset);
      const stages: readonly [number, GrubStage][] = [
        [0, "roll_wind_up"],
        [0.999, "roll_wind_up"],
        [1, "roll"],
        [2.5, "roll"],
        [2.501, "spit_wind_up"],
        [3.499, "spit_wind_up"],
        [3.5, "spit"],
        [4.5, "spit"],
        [7.499, "spit"],
        [7.5, "sulk"],
        [10.499, "sulk"],
        [10.5, "roll_wind_up"],
      ];
      let total = 0;
      for (const [at, stage] of stages) {
        now = at;
        const action = grub.step(self, critter);
        expect(action.stage, `at ${at} s`).toBe(stage);
        total += action.move.len();
        if (at === 4.5) {
          // The first blob left 1 s ago.
          expect(action.hazards[0]).toEqual(blob(6.25 + flown, 5.25));
        }
      }
      expect(total).toBeCloseTo(rolled, 9);
    },
  );
});
