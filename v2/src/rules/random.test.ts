import { describe, expect, it } from "vitest";
import { seededRng } from "./random";

/** The first numbers that a source with this seed gives. */
function numbers(seed: number): number[] {
  const rng = seededRng(seed);
  return Array.from({ length: 1000 }, () => rng());
}

describe("a seeded random source", () => {
  it("gives the same numbers for the same seed and others for another seed", () => {
    expect(numbers(1)).toEqual(numbers(1));
    expect(numbers(2)).not.toEqual(numbers(1));
  });

  it("gives numbers from 0 up to but not including 1, spread over that range", () => {
    const got = numbers(1);

    expect(got.filter((n) => n < 0 || n >= 1)).toEqual([]);
    expect(Math.min(...got)).toBeLessThan(0.05);
    expect(Math.max(...got)).toBeGreaterThan(0.95);
  });
});
