import { beforeEach, describe, expect, it } from "vitest";
import { TICKS_PER_SECOND } from "../tick";
import { Health, petalMaximum } from "./health";

/** The game time in seconds that the health reads; each test moves it on. */
let now: number;
let health: Health;

beforeEach(() => {
  now = 0;
  health = new Health(() => now);
});

describe("petals", () => {
  it("never go below zero", () => {
    expect(health.hit(5)).toBe(true);

    expect(health.petals()).toBe(0);
  });

  it("start at three and are healed up to the maximum, which grows by one up to five without adding a petal", () => {
    expect([health.petals(), health.max()]).toEqual([3, 3]);

    health.hit(2);
    health.heal(0);
    health.heal(-1);
    expect(health.petals()).toBe(1);
    health.heal(10);
    expect(health.petals()).toBe(3);

    expect(health.growMax()).toBe(true);
    expect([health.petals(), health.max()]).toEqual([3, 4]);
    expect(health.growMax()).toBe(true);
    expect([health.petals(), health.max()]).toEqual([3, 5]);
    expect(health.growMax()).toBe(false);
    expect([health.petals(), health.max()]).toEqual([3, 5]);

    health.heal(10);
    expect(health.petals()).toBe(5);
  });

  it.each([
    { bigPetals: 0, maximum: 3 },
    { bigPetals: 1, maximum: 4 },
    { bigPetals: 3, maximum: 5 },
  ])(
    "are at most $maximum for a critter that holds $bigPetals Big Petals",
    ({ bigPetals, maximum }) => {
      expect(petalMaximum(bigPetals)).toBe(maximum);
    },
  );
});

describe("invulnerability", () => {
  it("lasts one second after a hit, in which further hits do nothing", () => {
    now = 10;
    expect(health.hit(1)).toBe(true);
    expect(health.petals()).toBe(2);

    now = 10.999;
    expect(health.invulnerable()).toBe(true);
    expect(health.hit(1)).toBe(false);
    expect(health.petals()).toBe(2);

    now = 11;
    expect(health.invulnerable()).toBe(false);
    expect(health.hit(1)).toBe(true);
    expect(health.petals()).toBe(1);
  });

  it("ends on the sixtieth tick, also when the clock's rounding falls short of a second", () => {
    now = 1 / TICKS_PER_SECOND;
    health.hit(1);

    now = 60 / TICKS_PER_SECOND;
    expect(health.invulnerable()).toBe(true);
    now = 61 / TICKS_PER_SECOND;
    expect(health.invulnerable()).toBe(false);
  });

  it.each([0, -2])("does not start with a hit of %d damage", (damage) => {
    expect(health.hit(damage)).toBe(false);
    expect(health.invulnerable()).toBe(false);

    expect(health.hit(1)).toBe(true);
    expect(health.petals()).toBe(2);
  });
});

describe("the nap", () => {
  it("starts at zero petals, ignores hits and hearts, and ends with the current maximum", () => {
    health.growMax();
    expect(health.napping()).toBe(false);
    expect(health.hit(3)).toBe(true);
    expect(health.napping()).toBe(true);

    now = 2;
    expect(health.hit(1)).toBe(false);
    health.heal(2);
    expect(health.petals()).toBe(0);
    expect(health.napping()).toBe(true);

    health.wake();
    expect(health.napping()).toBe(false);
    expect(health.petals()).toBe(4);
  });
});
