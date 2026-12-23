import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { newBehaviour } from "./behaviour";
import type { Behaviour, Phase } from "./behaviour";

/** The game time in seconds that the bee reads; each test moves it on. */
let now: number;
/** Flies 1.5 units a second after a telegraph of 0.6 s. */
let bee: Behaviour;

beforeEach(() => {
  now = 0;
  bee = newBehaviour(
    {
      id: "buzzy_bee",
      name: { en: "Buzzy Bee", sv: "Surrande bi" },
      sprite: "enemies/buzzy_bee",
      behaviour: "fly_wave",
      hp: 1,
      damage: 1,
      speed: 24,
      telegraphSeconds: 0.6,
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

/** Only the hurt-box of a bee whose feet are at (x, y). */
function body(x: number, y: number) {
  return [{ min: near(x - 0.3, y - 0.8), max: near(x + 0.3, y - 0.2) }];
}

describe("a fly_wave enemy", () => {
  it("flies 3 units along the line it picked in one full sway, hurting all the way, and rests", () => {
    const far = new Vec(18.75, 6.25);
    const right = new Vec(9.25, 6.25);
    const below = new Vec(6.25, 8.75);
    const steps: {
      at: number;
      target: Vec;
      phase: Phase;
      move?: Vec;
      hazards?: object[];
    }[] = [
      { at: 0, target: far, phase: "idle" },
      // Just out of the notice range of 3.5 units, then exactly on it: the line
      // is picked and the buzz lasts 0.6 s.
      { at: 1, target: new Vec(9.76, 6.25), phase: "idle" },
      { at: 1, target: new Vec(9.75, 6.25), phase: "telegraph" },
      // The critter steps down during the buzz; the line stays.
      { at: 1.5, target: below, phase: "telegraph" },
      { at: 1.599, target: below, phase: "telegraph" },
      // The flight starts at 1.6 s and takes 2 s, as long as the sway.
      { at: 1.6, target: below, phase: "attack", hazards: body(6.25, 6.25) },
      // A quarter of the sway: 0.5 units to one side of the line.
      {
        at: 2.1,
        target: below,
        phase: "attack",
        move: new Vec(0.75, 0.5),
        hazards: body(6.25, 6.25),
      },
      // Half of it: back on the line.
      {
        at: 2.6,
        target: below,
        phase: "attack",
        move: new Vec(0.75, -0.5),
        hazards: body(7, 6.75),
      },
      // Three quarters: 0.5 units to the other side.
      {
        at: 3.1,
        target: below,
        phase: "attack",
        move: new Vec(0.75, -0.5),
        hazards: body(7.75, 6.25),
      },
      // The end, on the line again.
      {
        at: 3.6,
        target: below,
        phase: "attack",
        move: new Vec(0.75, 0.5),
        hazards: body(8.5, 5.75),
      },
      // It rests until 4.4 s, even with the critter near.
      { at: 3.7, target: right, phase: "recover" },
      { at: 4.399, target: right, phase: "recover" },
      { at: 4.4, target: right, phase: "telegraph" },
    ];

    let self = new Vec(6.25, 6.25);
    for (const step of steps) {
      const { at, target, phase, move = new Vec(0, 0), hazards = [] } = step;
      now = at;
      const action = bee.step(self, target);
      expect(action, `at ${at} s`).toEqual({
        phase,
        move: near(move.x, move.y),
        hazards,
      });
      self = self.add(action.move);
    }
    expect(self).toEqual(near(9.25, 6.25));
  });

  it("sways to the sides of its line when it flies down", () => {
    const self = new Vec(6.25, 6.25);
    const below = new Vec(6.25, 9.25);
    bee.step(self, below);

    now = 1.1;

    expect(bee.step(self, below).move).toEqual(near(-0.5, 0.75));
  });

  it("flies as far, rests as long and flies again when a step comes late", () => {
    const self = new Vec(6.25, 6.25);
    const right = new Vec(9.25, 6.25);
    bee.step(self, right);

    // The flight ran from 0.6 s to 2.6 s, all between two steps.
    now = 3.1;
    expect(bee.step(self, right)).toMatchObject({
      phase: "attack",
      move: near(3, 0),
    });
    now = 3.4;
    expect(bee.step(self, right).phase).toBe("telegraph");
    // The next flight began at 4 s.
    now = 4.5;
    expect(bee.step(self, right)).toMatchObject({
      phase: "attack",
      move: near(0.75, 0.5),
    });
  });
});
