import { beforeEach, describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { newBehaviour } from "./behaviour";
import type { Behaviour, Phase } from "./behaviour";
import { hurtBox, overlap } from "./boxes";

/** The game time in seconds that the beast reads; each test moves it on. */
let now: number;
/** Runs 3.75 units a second after a telegraph of 0.8 s. */
let beast: Behaviour;

beforeEach(() => {
  now = 0;
  beast = newBehaviour(
    {
      id: "thistle_beast",
      name: { en: "Thistle Beast", sv: "Tistelbest" },
      sprite: "enemies/thistle_beast",
      behaviour: "charge",
      hp: 2,
      damage: 1,
      speed: 60,
      telegraphSeconds: 0.8,
      drops: [],
      littleExplorer: undefined,
    },
    () => now,
  );
});

/** A point up to the rounding of clock times. */
function near(x: number, y: number) {
  return { x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) };
}

/** Only the hurt-box of a beast that stands at (x, 6.25). */
function body(x: number) {
  return [{ min: near(x - 0.3, 5.45), max: near(x + 0.3, 6.05) }];
}

describe("a charge enemy", () => {
  it("picks its line when it starts to shake, runs 4.5 units along it and rests", () => {
    const far = new Vec(18.75, 6.25);
    const below = new Vec(9.375, 8.75);
    const above = new Vec(7.375, 3.75);
    const beside = new Vec(11.25, 6.25);
    const steps: {
      at: number;
      target: Vec;
      phase: Phase;
      move?: number;
      hazards?: object[];
    }[] = [
      { at: 0, target: far, phase: "idle" },
      // Just out of the notice range of 4 units, then exactly on it: the line
      // is picked and the shake lasts 0.8 s.
      { at: 1, target: new Vec(10.26, 6.25), phase: "idle" },
      { at: 1, target: new Vec(10.25, 6.25), phase: "telegraph" },
      // The critter steps down during the shake; the line stays.
      { at: 1.4, target: below, phase: "telegraph" },
      { at: 1.799, target: below, phase: "telegraph" },
      // The charge starts at 1.8 s and takes 1.2 s.
      { at: 1.8, target: below, phase: "attack", hazards: body(6.25) },
      {
        at: 2.1,
        target: below,
        phase: "attack",
        move: 1.125,
        hazards: body(6.25),
      },
      // The critter moves above the beast during the charge; the line stays.
      {
        at: 2.4,
        target: above,
        phase: "attack",
        move: 1.125,
        hazards: body(7.375),
      },
      {
        at: 3,
        target: above,
        phase: "attack",
        move: 2.25,
        hazards: body(8.5),
      },
      // It rests until 4 s, even with the critter beside it.
      { at: 3.1, target: beside, phase: "recover" },
      { at: 3.999, target: beside, phase: "recover" },
      { at: 4, target: far, phase: "idle" },
    ];

    let self = new Vec(6.25, 6.25);
    for (const { at, target, phase, move = 0, hazards = [] } of steps) {
      now = at;
      const action = beast.step(self, target);
      expect(action, `at ${at} s`).toEqual({
        phase,
        move: near(move, 0),
        hazards,
      });
      self = self.add(action.move);
    }
    expect(self).toEqual(near(10.75, 6.25));
  });

  it.each([1 / 60, 0.07, 0.5, 2.5])(
    "runs exactly 4.5 units in ticks of %d s",
    (tick) => {
      let self = new Vec(6.25, 6.25);
      // The charge ends at 2 s and the rest at 3 s.
      for (let i = 0; i * tick < 3; i++) {
        now = i * tick;
        self = self.add(beast.step(self, new Vec(9.25, 6.25)).move);
      }

      expect(self).toEqual(near(10.75, 6.25));
    },
  );

  it("starts its next charge from where it stands", () => {
    const self = new Vec(6.25, 6.25);
    const right = new Vec(9.25, 6.25);
    beast.step(self, right);
    now = 2;
    beast.step(self, right);
    now = 3;
    expect(beast.step(self, right).phase).toBe("telegraph");

    // The next charge began at 3.8 s.
    now = 4;
    expect(beast.step(self, right).move).toEqual(near(0.75, 0));
  });

  it.each([
    {
      name: "runs into a critter that stays in its line",
      stepTo: new Vec(9.25, 6.25),
      want: true,
    },
    {
      name: "misses a critter that steps one unit aside during the shake",
      stepTo: new Vec(9.25, 7.25),
      want: false,
    },
  ])("$name", ({ stepTo, want }) => {
    let self = new Vec(6.25, 6.25);
    let hit = false;
    let charged = false;
    for (let i = 0; i <= 300; i++) {
      now = i / 100;
      const feet = now < 0.4 ? new Vec(9.25, 6.25) : stepTo;
      const critter = hurtBox(
        new Rect(feet.sub(new Vec(0.5, 1)), feet.add(new Vec(0.5, 0))),
      );
      const { phase, move, hazards } = beast.step(self, feet);
      charged ||= phase === "attack";
      hit ||= hazards.some((hazard) => overlap(hazard, critter));
      self = self.add(move);
    }

    expect(charged).toBe(true);
    expect(hit).toBe(want);
  });
});

describe("a charge that a wall cuts short", () => {
  const self = new Vec(6.25, 6.25);
  const critter = new Vec(9.25, 6.25);
  const still = near(0, 0);

  it("stops there without hurting and rests one second from then", () => {
    beast.step(self, critter);
    now = 1;
    expect(beast.step(self, critter).phase).toBe("attack");

    expect(beast.blocked?.()).toEqual({
      phase: "recover",
      move: still,
      hazards: [],
    });
    now = 1.999;
    expect(beast.step(self, critter)).toEqual({
      phase: "recover",
      move: still,
      hazards: [],
    });
    now = 2;
    expect(beast.step(self, critter).phase).toBe("telegraph");
  });

  it("rests from the end of the charge when the wall stops its last step", () => {
    beast.step(self, critter);
    now = 2.3;
    // The charge ended at 2 s, between two steps.
    expect(beast.step(self, critter).phase).toBe("attack");

    expect(beast.blocked?.()).toEqual({
      phase: "recover",
      move: still,
      hazards: [],
    });
    now = 2.999;
    expect(beast.step(self, critter).phase).toBe("recover");
    now = 3;
    expect(beast.step(self, critter).phase).toBe("telegraph");
  });
});
