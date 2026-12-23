/** How many seconds the picture takes to fade out, and again to fade in. */
const FADE_SECONDS = 0.2;

/**
 * How close to an end of the fade counts as that end, so that ticks whose
 * lengths add up to FADE_SECONDS with a rounding error still finish it.
 */
const ROUNDING_SECONDS = 1e-9;

/**
 * The timing of the fade between two maps: the picture fades out under one flat
 * colour, stays covered until the next map is ready, and fades in again. It is
 * driven only by the time it is updated with; drawing it is up to the caller.
 */
export class Fade {
  /** How far the picture is covered, from 0 to FADE_SECONDS. */
  private coveredSeconds = 0;
  /** Whether the picture is fading out, or is covered and waits. */
  private leaving = false;
  /** Whether the next map can be shown. */
  private nextReady = false;

  /**
   * Fades the picture out, and waits for a new ready(). A fade that is still
   * under way goes on from how far the picture is covered, without a jump.
   */
  start(): void {
    this.leaving = true;
    this.nextReady = false;
  }

  /**
   * Tells that the next map can be shown. The picture fades in from the first
   * update after it is fully covered, also when this is called before that.
   */
  ready(): void {
    this.nextReady = true;
  }

  /** Moves the fade on by dtSeconds. */
  update(dtSeconds: number): void {
    if (this.covered() && this.nextReady) {
      this.leaving = false;
    }
    if (this.leaving) {
      this.coveredSeconds += dtSeconds;
      if (this.coveredSeconds > FADE_SECONDS - ROUNDING_SECONDS) {
        this.coveredSeconds = FADE_SECONDS;
      }
    } else {
      this.coveredSeconds -= dtSeconds;
      if (this.coveredSeconds < ROUNDING_SECONDS) {
        this.coveredSeconds = 0;
      }
    }
  }

  /**
   * How opaque the flat colour over the picture is, from 0 to 1, eased with
   * smoothstep so that it leaves and lands softly.
   */
  opacity(): number {
    const x = this.coveredSeconds / FADE_SECONDS;
    return x * x * (3 - 2 * x);
  }

  /**
   * Whether the picture is fully covered, so that the map under it can be
   * replaced unseen. It is for at least one update of every fade.
   */
  covered(): boolean {
    return this.leaving && this.coveredSeconds === FADE_SECONDS;
  }

  /** Whether no fade is under way, as before the first start. */
  over(): boolean {
    return !this.leaving && this.coveredSeconds === 0;
  }
}
