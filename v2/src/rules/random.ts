/** A source of random numbers from 0 up to but not including 1. */
export type Rng = () => number;

/**
 * A random source that gives the same numbers every time for the same seed, a
 * whole number. It is the mulberry32 generator: small and fast, and random
 * enough for a game, but not for secrets.
 */
export function seededRng(seed: number): Rng {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
