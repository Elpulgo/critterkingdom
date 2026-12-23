/** How many times a second the rules advance; the same rate as v1. */
export const TICKS_PER_SECOND = 60;

/**
 * The game time. It counts in ticks, so that whole ticks add up without
 * rounding: after sixty of them it is exactly 1.
 */
export class GameClock {
  private ticks = 0;

  /** The seconds of game time that have passed; it can be handed on as it is. */
  readonly now = (): number => this.ticks / TICKS_PER_SECOND;

  /** Moves the time on by dtSeconds. */
  advance(dtSeconds: number): void {
    this.ticks += dtSeconds * TICKS_PER_SECOND;
  }
}
