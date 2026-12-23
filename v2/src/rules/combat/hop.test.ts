import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { newBehaviour } from "./behaviour";
import type { Behaviour, Phase } from "./behaviour";

/** The game time in seconds that the slime reads; each test moves it on. */
let now: number;
/** Hops 1.875 units a second after a telegraph of 0.6 s. */
let slime: Behaviour;

beforeEach(() => {
  now = 0;
  slime = newBehaviour(
    {
      id: "sulky_slime",
      name: { en: "Sulky Slime", sv: "Surt Slem" },
      sprite: "enemies/sulky_slime",
      behaviour: "hop_toward",
      hp: 1,
      damage: 1,
      speed: 30,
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

/** Only the hurt-box of a slime that stands at (x, 6.25). */
function body(x: number) {
  return [{ min: near(x - 0.3, 5.45), max: near(x + 0.3, 6.05) }];
}

describe("a hop_toward enemy", () => {
  it("idles until the critter is near, winds up, hops once to where the critter was and rests", () => {
    const far = new Vec(18.75, 6.25);
    const right = new Vec(8.125, 6.25);
    const below = new Vec(6.4375, 8.75);
    const beside = new Vec(7.5, 6.25);
    const steps: {
      at: number;
      target: Vec;
      phase: Phase;
      move?: number;
      hazards?: object[];
    }[] = [
      { at: 0, target: far, phase: "idle" },
      // Just out of the notice range of 3 units, then exactly on it: the squash
      // starts and lasts 0.6 s.
      { at: 1, target: new Vec(9.26, 6.25), phase: "idle" },
      { at: 1, target: new Vec(9.25, 6.25), phase: "telegraph" },
      { at: 1.3, target: right, phase: "telegraph" },
      { at: 1.599, target: right, phase: "telegraph" },
      // The hop starts at 1.6 s and covers 0.9375 units in 0.5 s.
      { at: 1.6, target: right, phase: "attack", hazards: body(6.25) },
      {
        at: 1.7,
        target: right,
        phase: "attack",
        move: 0.1875,
        hazards: body(6.25),
      },
      // The critter steps down; the hop keeps its line.
      {
        at: 1.9,
        target: below,
        phase: "attack",
        move: 0.375,
        hazards: body(6.4375),
      },
      // It lands at 2.1 s.
      {
        at: 2.1,
        target: below,
        phase: "attack",
        move: 0.375,
        hazards: body(6.8125),
      },
      // It rests until 2.7 s, even with the critter beside it.
      { at: 2.2, target: beside, phase: "recover" },
      { at: 2.699, target: beside, phase: "recover" },
      { at: 2.7, target: far, phase: "idle" },
    ];

    let self = new Vec(6.25, 6.25);
    for (const { at, target, phase, move = 0, hazards = [] } of steps) {
      now = at;
      const action = slime.step(self, target);
      expect(action, `at ${at} s`).toEqual({
        phase,
        move: near(move, 0),
        hazards,
      });
      self = self.add(action.move);
    }
    expect(self).toEqual(near(7.1875, 6.25));
  });

  it("hops to where the critter is when the wind-up ends, not when it noticed the critter", () => {
    const self = new Vec(6.25, 6.25);
    slime.step(self, new Vec(8.125, 6.25));

    now = 0.6;
    slime.step(self, new Vec(6.25, 8.125));
    now = 1.1;

    expect(slime.step(self, new Vec(6.25, 8.125)).move).toEqual(
      near(0, 0.9375),
    );
  });

  it("hops as far, rests as long and hops again when a step comes late", () => {
    const self = new Vec(6.25, 6.25);
    const right = new Vec(8.125, 6.25);
    slime.step(self, right);

    // The hop ran from 0.6 s to 1.1 s, all between two steps.
    now = 1.3;
    expect(slime.step(self, right)).toMatchObject({
      phase: "attack",
      move: near(0.9375, 0),
    });
    now = 1.7;
    expect(slime.step(self, right).phase).toBe("telegraph");
    // The next hop began at 2.3 s.
    now = 2.4;
    expect(slime.step(self, right)).toMatchObject({
      phase: "attack",
      move: near(0.1875, 0),
    });
  });
});
