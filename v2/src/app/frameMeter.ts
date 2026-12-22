/** How far back the averages go. */
const WINDOW_MS = 500;

export interface FrameTiming {
  framesPerSecond: number;
  /** The average time from one frame to the next. */
  frameMs: number;
}

export interface FrameMeter {
  /** Counts a frame that was drawn at this time, in milliseconds. */
  addFrame(nowMs: number): void;
  /**
   * Averages over the last half second before the newest frame. Both numbers
   * are 0 while that holds fewer than two frames.
   */
  read(): FrameTiming;
}

/** Measures how fast the frames follow each other. */
export function createFrameMeter(): FrameMeter {
  let frameTimes: number[] = [];

  return {
    addFrame(nowMs) {
      frameTimes = frameTimes.filter((time) => nowMs - time <= WINDOW_MS);
      frameTimes.push(nowMs);
    },
    read() {
      const intervals = frameTimes.length - 1;
      const elapsedMs = (frameTimes.at(-1) ?? 0) - (frameTimes[0] ?? 0);
      // Also 0 for two frames at one time, which a coarse clock can give.
      if (elapsedMs === 0) {
        return { framesPerSecond: 0, frameMs: 0 };
      }
      return {
        framesPerSecond: (intervals * 1000) / elapsedMs,
        frameMs: elapsedMs / intervals,
      };
    },
  };
}
