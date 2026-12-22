/** How fast dialogue text types out; the same rate as v1. */
const CHARS_PER_SECOND = 40;

/**
 * Reveals one line of text a character at a time. A character is a Unicode code
 * point, so "å" counts as one.
 */
export class Typewriter {
  private readonly characters: readonly string[];
  private elapsed = 0;
  private shown = 0;

  constructor(text: string) {
    this.characters = [...text];
  }

  /** Moves the typing on by dtSeconds. */
  update(dtSeconds: number): void {
    if (this.done()) {
      return;
    }
    this.elapsed += dtSeconds;
    // The small nudge keeps sums of tick times such as 30 × 1/60 from landing a
    // hair under a whole character.
    const typed = Math.floor(this.elapsed * CHARS_PER_SECOND + 1e-9);
    this.shown = Math.min(typed, this.characters.length);
  }

  /** Shows the whole text at once. */
  skip(): void {
    this.shown = this.characters.length;
  }

  /** Whether the whole text is shown. */
  done(): boolean {
    return this.shown >= this.characters.length;
  }

  /** The part of the text typed so far. */
  visible(): string {
    return this.characters.slice(0, this.shown).join("");
  }
}
