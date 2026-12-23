import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { newBehaviour } from "./behaviour";
import type { Behaviour, Phase } from "./behaviour";

/** The game time in seconds that the pinecone reads; each test moves it on. */
let now: number;
/** Rolls 2.5 units a second after a telegraph of 0.6 s. */
let pinecone: Behaviour;

beforeEach(() => {
  now = 0;
  pinecone = newBehaviour(
    {
      id: "rolling_pinecone",
      name: { en: "Rolling Pinecone", sv: "Rullande kotte" },
      sprite: "enemies/rolling_pinecone",
      behaviour: "roll",
      hp: 2,
      damage: 1,
      speed: 40,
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

/** Only the hurt-box of a pinecone that stands at (x, 6.25). */
function body(x: number) {
  return [{ min: near(x - 0.3, 5.45), max: near(x + 0.3, 6.05) }];
}

describe("a roll enemy", () => {
  it("rolls 4 units along the line it picked, then is dizzy, the only time it can be hit", () => {
    const far = new Vec(18.75, 6.25);
    const right = new Vec(8.75, 6.25);
    const below = new Vec(8.75, 8.75);
    const steps: {
      at: number;
      target: Vec;
      phase: Phase;
      move?: number;
      hazards?: object[];
      vulnerable?: boolean;
    }[] = [
      { at: 0, target: far, phase: "idle" },
      // Just out of the notice range of 4 units, then exactly on it: the line
      // is picked and the wind-up lasts 0.6 s.
      { at: 1, target: new Vec(10.26, 6.25), phase: "idle" },
      { at: 1, target: new Vec(10.25, 6.25), phase: "telegraph" },
      // The critter steps down during the wind-up; the line stays.
      { at: 1.5, target: below, phase: "telegraph" },
      // The roll starts at 1.6 s and takes 1.6 s.
      { at: 1.6, target: below, phase: "attack", hazards: body(6.25) },
      {
        at: 1.9,
        target: below,
        phase: "attack",
        move: 0.75,
        hazards: body(6.25),
      },
      // The step that ends the roll still hurts, so it cannot be hit yet.
      { at: 3.2, target: below, phase: "attack", move: 3.25, hazards: body(7) },
      // It is dizzy until 4.4 s, even with the critter near.
      { at: 3.3, target: right, phase: "recover", vulnerable: true },
      { at: 4.399, target: right, phase: "recover", vulnerable: true },
      { at: 4.4, target: far, phase: "idle" },
    ];

    let self = new Vec(6.25, 6.25);
    for (const step of steps) {
      const { at, target, phase, move = 0, hazards = [] } = step;
      now = at;
      const action = pinecone.step(self, target);
      expect(action, `at ${at} s`).toEqual({
        phase,
        move: near(move, 0),
        hazards,
      });
      expect(pinecone.vulnerable?.(action.phase), `at ${at} s`).toBe(
        step.vulnerable ?? false,
      );
      self = self.add(action.move);
    }
    expect(self).toEqual(near(10.25, 6.25));
  });

  it("rolls as far, is dizzy as long and rolls again when a step comes late", () => {
    const self = new Vec(6.25, 6.25);
    const right = new Vec(8.75, 6.25);
    pinecone.step(self, right);

    // The roll ran from 0.6 s to 2.2 s, all between two steps.
    now = 2.8;
    expect(pinecone.step(self, right)).toMatchObject({
      phase: "attack",
      move: near(4, 0),
    });
    now = 3.4;
    expect(pinecone.step(self, right).phase).toBe("telegraph");
    // The next roll began at 4 s.
    now = 4.3;
    expect(pinecone.step(self, right)).toMatchObject({
      phase: "attack",
      move: near(0.75, 0),
    });
  });
});

describe("a roll that a wall cuts short", () => {
  const self = new Vec(6.25, 6.25);
  const critter = new Vec(8.75, 6.25);
  const dizzy = { phase: "recover", move: near(0, 0), hazards: [] };

  it("stops there dizzy and can be hit for 1.2 s from then", () => {
    pinecone.step(self, critter);
    now = 0.9;
    expect(pinecone.step(self, critter).phase).toBe("attack");

    expect(pinecone.blocked?.()).toEqual(dizzy);
    expect(pinecone.vulnerable?.("recover")).toBe(true);
    now = 2.099;
    expect(pinecone.step(self, critter)).toEqual(dizzy);
    now = 2.1;
    expect(pinecone.step(self, critter).phase).toBe("telegraph");
  });

  it("is dizzy from the end of the roll when the wall stops its last step", () => {
    pinecone.step(self, critter);
    now = 2.5;
    // The roll ended at 2.2 s, between two steps.
    expect(pinecone.step(self, critter).phase).toBe("attack");

    expect(pinecone.blocked?.()).toEqual(dizzy);
    now = 3.399;
    expect(pinecone.step(self, critter).phase).toBe("recover");
    now = 3.4;
    expect(pinecone.step(self, critter).phase).toBe("telegraph");
  });
});
