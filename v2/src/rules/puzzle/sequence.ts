/**
 * What one press did to a sequence:
 *
 * - "advanced": it was the next one in the order, and more are left.
 * - "solved": it was the last one in the order, or the sequence was already
 *   solved and the press changed nothing.
 * - "reset": it was out of order and the progress started over. A wrong press
 *   of the first piece counts as the new first press, so progress is then 1
 *   rather than 0.
 */
export type PressResult = "advanced" | "solved" | "reset";

/**
 * An ordered solve: pieces 0 to n-1 must be pressed in that order, like
 * mushrooms lit in the order a painting shows or tiles stepped on in order. A
 * wrong press starts it over; once solved it stays solved.
 */
export class Sequence {
  private readonly pieces: number;
  private pressed = 0;

  /** Throws when there is not at least one piece, as there is nothing to press. */
  constructor(pieces: number) {
    if (pieces < 1) {
      throw new Error(`puzzle: sequence of ${pieces} pieces`);
    }
    this.pieces = pieces;
  }

  /**
   * Presses a piece, counted from 0 in the solve order, and says what it did.
   * An index outside the sequence is a wrong press.
   */
  press(piece: number): PressResult {
    if (this.solved) {
      return "solved";
    }
    if (piece === this.pressed) {
      this.pressed++;
      return this.solved ? "solved" : "advanced";
    }
    this.pressed = piece === 0 ? 1 : 0;
    return "reset";
  }

  /**
   * How many pieces, from the first, have been pressed in order: pieces 0 to
   * progress-1 are lit or pressed and the rest are not.
   */
  get progress(): number {
    return this.pressed;
  }

  /** Whether every piece has been pressed in order. */
  get solved(): boolean {
    return this.pressed === this.pieces;
  }
}
