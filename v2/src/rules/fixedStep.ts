export interface FixedStepperOptions {
  /** The length of one tick. */
  stepSeconds: number;
  /** The most time one frame may add, so a long frame is not caught up with. */
  maxFrameSeconds: number;
}

export interface FixedStepper {
  /** Adds the time since the last frame and says what that frame has to do. */
  advance(elapsedSeconds: number): FrameSteps;
}

export interface FrameSteps {
  /** How many ticks to run now. */
  steps: number;
  /** How far the time is into the next tick, in [0, 1). */
  alpha: number;
}

/**
 * The part of a tick that may be missing when the tick runs. Frame times that
 * add up to a whole tick can fall just short of it through rounding.
 */
const ROUNDING_TICKS = 1e-9;

/**
 * Splits uneven frame times into ticks of one fixed length. Time that does not
 * fill a tick is carried to the next frame.
 */
export function createFixedStepper({
  stepSeconds,
  maxFrameSeconds,
}: FixedStepperOptions): FixedStepper {
  let pendingTicks = 0;
  return {
    advance(elapsedSeconds) {
      pendingTicks += Math.min(elapsedSeconds, maxFrameSeconds) / stepSeconds;
      const steps = Math.floor(pendingTicks + ROUNDING_TICKS);
      // Just below zero when a tick ran early; kept, so no time is made up.
      pendingTicks -= steps;
      return { steps, alpha: Math.max(0, pendingTicks) };
    },
  };
}
