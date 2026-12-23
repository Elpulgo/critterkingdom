import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { TICKS_PER_SECOND } from "../tick";
import { Effects } from "./effects";

let effects: Effects;

beforeEach(() => {
  effects = new Effects();
});

/** A particle at (x, y), all numbers up to a ten thousandth. */
function particle(kind: string, x: number, y: number, alpha: number) {
  return {
    kind,
    pos: { x: expect.closeTo(x, 4), y: expect.closeTo(y, 4) },
    alpha: expect.closeTo(alpha, 4),
  };
}

/**
 * Checks a burst at its start, halfway through its life and at its end, and
 * that it is gone one tick later.
 */
function expectBurst(
  life: number,
  start: object[],
  halfway: object[],
  end: object[],
): void {
  expect(effects.particles()).toEqual(start);
  effects.update(life / 2);
  expect(effects.particles()).toEqual(halfway);
  effects.update(life / 2);
  expect(effects.particles()).toEqual(end);
  effects.update(1 / TICKS_PER_SECOND);
  expect(effects.particles()).toEqual([]);
}

// Everything that flies out slows down on its way: halfway through its life it
// has gone 1 - (1 - 0.5)^2 = 3/4 of its distance.
describe("a burst", () => {
  it("of a pop spreads six dots 0.5 units from the hit in a fifth of a second", () => {
    // At 0, 60, 120, ... degrees.
    const dots = (r: number, alpha: number) => {
      const [c, s] = [0.5 * r, 0.8660254 * r];
      return [
        particle("dot", 10 + r, 20, alpha),
        particle("dot", 10 + c, 20 + s, alpha),
        particle("dot", 10 - c, 20 + s, alpha),
        particle("dot", 10 - r, 20, alpha),
        particle("dot", 10 - c, 20 - s, alpha),
        particle("dot", 10 + c, 20 - s, alpha),
      ];
    };
    effects.add("pop", new Vec(10, 20));

    expectBurst(0.2, dots(0, 1), dots(0.375, 0.5), dots(0.5, 0));
  });

  it("of a poof spreads flowers and hearts in turn 0.875 units, fading out over 0.6 s", () => {
    // Eight particles at 0, 45, 90, ... degrees.
    const poof = (r: number, alpha: number) => {
      const d = 0.7071068 * r;
      return [
        particle("flower", 40 + r, 30, alpha),
        particle("heart", 40 + d, 30 + d, alpha),
        particle("flower", 40, 30 + r, alpha),
        particle("heart", 40 - d, 30 + d, alpha),
        particle("flower", 40 - r, 30, alpha),
        particle("heart", 40 - d, 30 - d, alpha),
        particle("flower", 40, 30 - r, alpha),
        particle("heart", 40 + d, 30 - d, alpha),
      ];
    };
    effects.add("poof", new Vec(40, 30));

    expectBurst(0.6, poof(0, 1), poof(0.65625, 0.5), poof(0.875, 0));
  });

  it("of sparkles spreads six stars 0.75 units, the first straight up, fading out over 0.5 s", () => {
    // At steps of 60 degrees, clockwise from straight up.
    const stars = (r: number, alpha: number) => {
      const [c, s] = [0.8660254 * r, 0.5 * r];
      return [
        particle("sparkle", 10, 20 - r, alpha),
        particle("sparkle", 10 + c, 20 - s, alpha),
        particle("sparkle", 10 + c, 20 + s, alpha),
        particle("sparkle", 10, 20 + r, alpha),
        particle("sparkle", 10 - c, 20 + s, alpha),
        particle("sparkle", 10 - c, 20 - s, alpha),
      ];
    };
    effects.add("sparkle", new Vec(10, 20));

    expectBurst(0.5, stars(0, 1), stars(0.5625, 0.5), stars(0.75, 0));
  });

  it("of hearts lifts three hearts in a row by 1 unit, fading out over 0.8 s", () => {
    const hearts = (y: number, alpha: number) => [
      particle("heart", 39.625, y, alpha),
      particle("heart", 40, y, alpha),
      particle("heart", 40.375, y, alpha),
    ];
    effects.add("hearts", new Vec(40, 30));

    expectBurst(0.8, hearts(30, 1), hearts(29.25, 0.5), hearts(29, 0));
  });
});

it("a poof has a cloud in its middle that fades with it, and no other burst has one", () => {
  effects.add("poof", new Vec(40, 30));
  effects.add("pop", new Vec(10, 20));
  effects.add("sparkle", new Vec(10, 20));
  effects.add("hearts", new Vec(10, 20));

  effects.update(0.15);
  expect(effects.clouds()).toEqual([
    { pos: { x: 40, y: 30 }, alpha: expect.closeTo(0.75, 9) },
  ]);

  effects.update(0.5);
  expect(effects.clouds()).toEqual([]);
});

describe("the effects", () => {
  it("age every burst on its own and keep those that still have time left", () => {
    effects.add("hearts", new Vec(40, 30));
    effects.update(0.7);
    effects.add("pop", new Vec(10, 20));
    effects.update(0.15);

    // The hearts are 0.85 s old and gone; the pop is 0.15 s old.
    const particles = effects.particles();
    expect(particles.map(({ kind }) => kind)).toEqual(
      Array<string>(6).fill("dot"),
    );
    expect(particles[0].alpha).toBeCloseTo(0.25, 9);
  });

  it("are all gone after a reset", () => {
    effects.add("poof", new Vec(40, 30));
    effects.add("pop", new Vec(10, 20));

    effects.reset();

    expect(effects.particles()).toEqual([]);
  });
});
