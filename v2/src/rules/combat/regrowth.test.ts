import { beforeEach, describe, expect, it } from "vitest";
import { TICKS_PER_SECOND } from "../tick";
import { Health } from "./health";
import { Regrowth } from "./regrowth";

/** The ticks of game time that have passed; the health reads its clock from them. */
let ticks: number;
let health: Health;
let regrowth: Regrowth;

beforeEach(() => {
  ticks = 0;
  health = new Health(() => ticks / TICKS_PER_SECOND);
  regrowth = new Regrowth(health);
});

function pass(seconds: number, { fighting }: { fighting: boolean }): void {
  for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) {
    ticks++;
    regrowth.update(1 / TICKS_PER_SECOND, fighting);
  }
}

describe("regrowth", () => {
  it("gives one petal back every 20 seconds out of a fight, up to the maximum", () => {
    health.hit(2);

    pass(39, { fighting: false });
    expect(health.petals()).toBe(2);
    pass(1, { fighting: false });
    expect(health.petals()).toBe(3);
    pass(60, { fighting: false });
    expect(health.petals()).toBe(3);
  });

  it("waits during a fight without losing the time so far", () => {
    health.hit(2);

    pass(15, { fighting: false });
    pass(30, { fighting: true });
    expect(health.petals()).toBe(1);
    pass(4, { fighting: false });
    expect(health.petals()).toBe(1);
    pass(1, { fighting: false });
    expect(health.petals()).toBe(2);
  });

  it("waits during a nap without losing the time so far", () => {
    health.hit(1);
    pass(15, { fighting: false });
    health.hit(2);

    pass(30, { fighting: false });
    expect(health.petals()).toBe(0);
    health.wake();
    health.hit(1);
    pass(4, { fighting: false });
    expect(health.petals()).toBe(2);
    pass(1, { fighting: false });
    expect(health.petals()).toBe(3);
  });

  it("takes the full 20 seconds after a hit, however long the petals were full before", () => {
    pass(70, { fighting: false });
    health.hit(1);

    pass(19, { fighting: false });
    expect(health.petals()).toBe(2);
    pass(1, { fighting: false });
    expect(health.petals()).toBe(3);
  });
});
