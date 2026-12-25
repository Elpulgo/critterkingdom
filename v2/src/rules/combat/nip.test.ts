import { beforeEach, describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { TICKS_PER_SECOND } from "../tick";
import { cheerHop, Nipper } from "./nip";

const COMPANION = new Vec(10, 10);
const NEAR = new Vec(11, 10);
const FAR = new Vec(20, 10);

/** The ticks of game time that have passed; the nipper reads its clock from them. */
let ticks: number;
let nipper: Nipper;

beforeEach(() => {
  ticks = 0;
  nipper = new Nipper(() => ticks / TICKS_PER_SECOND);
});

/** Steps once a tick up to the time until, and returns when it nipped, in seconds. */
function nips(until: number, enemy: Vec): number[] {
  const times: number[] = [];
  for (; ticks < until * TICKS_PER_SECOND; ticks++) {
    if (nipper.step(COMPANION, [enemy]) !== undefined) {
      times.push(ticks / TICKS_PER_SECOND);
    }
  }
  return times;
}

describe("the companion's nip", () => {
  it("comes after an enemy has been near for 3 s, and every 3 s while one stays", () => {
    expect(nips(10, NEAR)).toEqual([3, 6, 9]);
  });

  it("waits the whole 3 s again after no enemy was near", () => {
    expect(nips(2, NEAR)).toEqual([]);
    expect(nips(2.5, FAR)).toEqual([]);
    expect(nips(6, NEAR)).toEqual([5.5]);
  });

  it("is only one after a long time without a step", () => {
    nips(1, NEAR);
    ticks = 20 * TICKS_PER_SECOND;

    expect(nips(24, NEAR)).toEqual([20, 23]);
  });

  it.each([
    { name: "one at exactly 2.5 units", xs: [12.5], picked: 0 },
    { name: "none just beyond that", xs: [12.51], picked: undefined },
    { name: "the nearest", xs: [12, 9, 11.5], picked: 1 },
    { name: "the first of two that are as near", xs: [11, 9], picked: 0 },
  ])("goes for $name", ({ xs, picked }) => {
    const enemies = xs.map((x) => new Vec(x, 10));
    nipper.step(COMPANION, enemies);
    ticks = 3 * TICKS_PER_SECOND;

    expect(nipper.step(COMPANION, enemies)).toBe(picked);
  });
});

it("a cheer is one hop of a second, 0.375 units high in the middle", () => {
  expect([0, 0.5, 1, 1.5].map(cheerHop)).toEqual([0, 0.375, 0, 0]);
});
