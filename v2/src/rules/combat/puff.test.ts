import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { newBehaviour } from "./behaviour";
import type { Behaviour, Phase } from "./behaviour";

/** The game time in seconds that the mushroom reads; each test moves it on. */
let now: number;
/** Its spores fly 1.5625 units a second after a telegraph of 0.9 s. */
let mushroom: Behaviour;

beforeEach(() => {
  now = 0;
  mushroom = newBehaviour(
    {
      id: "grumpy_mushroom",
      name: { en: "Grumpy Mushroom", sv: "Sur svamp" },
      sprite: "enemies/grumpy_mushroom",
      behaviour: "puff",
      hp: 1,
      damage: 1,
      speed: 25,
      telegraphSeconds: 0.9,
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

/** The box of 0.625 units of a spore around (x, y). */
function spore(x: number, y: number) {
  return {
    min: near(x - 0.3125, y - 0.3125),
    max: near(x + 0.3125, y + 0.3125),
  };
}

/**
 * Only the spores that flew distance up, down, left and right from the middle
 * of a mushroom that stands at (6.25, 6.25).
 */
function spores(distance: number) {
  return [
    spore(6.25, 5.75 - distance),
    spore(6.25, 5.75 + distance),
    spore(6.25 - distance, 5.75),
    spore(6.25 + distance, 5.75),
  ];
}

describe("a puff enemy", () => {
  const self = new Vec(6.25, 6.25);

  it("never moves and puffs four spores that vanish 3 units out, the only thing that hurts", () => {
    const far = new Vec(18.75, 6.25);
    const right = new Vec(8.125, 6.25);
    const steps: {
      at: number;
      target: Vec;
      phase: Phase;
      hazards?: object[];
    }[] = [
      { at: 0, target: far, phase: "idle" },
      // Just out of the notice range of 3.5 units, then exactly on it: it puffs
      // up for 0.9 s.
      { at: 1, target: new Vec(9.76, 6.25), phase: "idle" },
      { at: 1, target: new Vec(9.75, 6.25), phase: "telegraph" },
      // The critter presses against it while it puffs up.
      { at: 1.899, target: self, phase: "telegraph" },
      // The spores leave its middle at 1.9 s and take 1.92 s.
      { at: 1.9, target: self, phase: "attack", hazards: spores(0) },
      { at: 2.7, target: self, phase: "attack", hazards: spores(1.25) },
      { at: 3.82, target: self, phase: "attack", hazards: spores(3) },
      // It rests until 5.02 s, even with the critter beside it.
      { at: 3.83, target: self, phase: "recover" },
      { at: 5.019, target: right, phase: "recover" },
      { at: 5.02, target: far, phase: "idle" },
    ];

    for (const { at, target, phase, hazards = [] } of steps) {
      now = at;
      expect(mushroom.step(self, target), `at ${at} s`).toEqual({
        phase,
        move: near(0, 0),
        hazards,
      });
    }
  });

  it("puffs its spores no further, rests as long and puffs again when a step comes late", () => {
    const right = new Vec(8.125, 6.25);
    mushroom.step(self, right);

    // The spores flew from 0.9 s to 2.82 s, all between two steps.
    now = 3.5;
    expect(mushroom.step(self, right)).toEqual({
      phase: "attack",
      move: near(0, 0),
      hazards: spores(3),
    });
    now = 4.02;
    expect(mushroom.step(self, right).phase).toBe("telegraph");
    // The next spores left at 4.92 s.
    now = 5.72;
    expect(mushroom.step(self, right)).toEqual({
      phase: "attack",
      move: near(0, 0),
      hazards: spores(1.25),
    });
  });
});
