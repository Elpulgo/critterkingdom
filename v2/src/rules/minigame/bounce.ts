import type { Rng } from "../random";

/** How many flowers there are to press, numbered 0, 1 and 2 from the left. */
export const BOUNCE_FLOWERS = 3;

/** How many presses the sequence has. */
export const BOUNCE_STEPS = 3;

/**
 * What one press in Follow the Bounce did.
 *
 * - right: it was the next flower of the sequence, but not the last
 * - wrong: it was any other flower; progress starts over from the first step
 *   and the sequence stays the same
 * - won: it was the last flower of the sequence, or the round was already won
 */
export type BounceResult = "right" | "wrong" | "won";

/**
 * The rules of a round of Follow the Bounce: a fixed sequence of flowers,
 * which the player repeats press by press. A wrong press costs nothing but the
 * progress made so far, and tries are unlimited. Once won, the round stays won.
 */
export class Bounce {
  /** The flowers to press, in order. A flower may appear more than once. */
  readonly sequence: readonly number[];
  private pressed = 0;

  /** Draws the sequence from the random source. */
  constructor(rng: Rng) {
    this.sequence = Array.from({ length: BOUNCE_STEPS }, () =>
      Math.floor(rng() * BOUNCE_FLOWERS),
    );
  }

  /**
   * How many flowers of the sequence have been pressed right in a row so far;
   * all of them once won.
   */
  get progress(): number {
    return this.pressed;
  }

  /**
   * Presses a flower and says what it did. A flower that does not exist is a
   * wrong press. After the round is won, a press changes nothing.
   */
  press(flower: number): BounceResult {
    if (this.pressed === BOUNCE_STEPS) {
      return "won";
    }
    if (flower !== this.sequence[this.pressed]) {
      this.pressed = 0;
      return "wrong";
    }
    this.pressed++;
    return this.pressed === BOUNCE_STEPS ? "won" : "right";
  }
}
