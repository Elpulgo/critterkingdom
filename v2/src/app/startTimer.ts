export interface StartTiming {
  /** From opening the page until the title or the start button could be used. */
  readyMs: number | undefined;
  /** From the choice that started the game until its first frame was drawn. */
  firstFrameMs: number | undefined;
}

/**
 * Takes every time in milliseconds since the page was opened, as
 * performance.now() gives it.
 */
export interface StartTimer {
  /** The title shows, or the start button can be pressed. */
  ready(nowMs: number): void;
  /** The player chose a game on the title, or pressed the start button. */
  pressed(nowMs: number): void;
  /** A frame was drawn. Only the first one after that press counts. */
  firstFrame(nowMs: number): void;
  /** Each time is undefined until it is known. */
  read(): StartTiming;
}

/**
 * Measures how long the game takes to start, without the time that the player
 * takes to choose a game or to press the button.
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
