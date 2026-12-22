export interface StartTiming {
  /** From opening the page until the game could be started. */
  readyMs: number | undefined;
  /** From the press that started the game until its first frame was drawn. */
  firstFrameMs: number | undefined;
}

/**
 * Takes every time in milliseconds since the page was opened, as
 * performance.now() gives it.
 */
export interface StartTimer {
  /** Everything is loaded and the start button can be pressed. */
  ready(nowMs: number): void;
  /** The player pressed the start button. */
  pressed(nowMs: number): void;
  /** A frame was drawn. Only the first one after the press counts. */
  firstFrame(nowMs: number): void;
  /** Each time is undefined until it is known. */
  read(): StartTiming;
}

/**
 * Measures how long the game takes to start, without the time that the player
 * takes to press the button.
 */
export function createStartTimer(): StartTimer {
  let readyMs: number | undefined;
  let pressedMs: number | undefined;
  let firstFrameMs: number | undefined;

  return {
    ready(nowMs) {
      readyMs = nowMs;
    },
    pressed(nowMs) {
      pressedMs = nowMs;
    },
    firstFrame(nowMs) {
      if (pressedMs !== undefined) {
        firstFrameMs ??= nowMs - pressedMs;
      }
    },
    read: () => ({ readyMs, firstFrameMs }),
  };
}
