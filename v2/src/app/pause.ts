/** Something that stops while nobody is playing, such as the game loop. */
export interface PauseTarget {
  pause(): void;
  resume(): void;
}

export interface PauseControllerOptions {
  /** Where the events come from: the browser's own document and window. */
  page: { document: EventTarget; window: EventTarget };
  /** Tells whether the page is hidden now, as document.hidden does. */
  isHidden: () => boolean;
  targets: readonly PauseTarget[];
}

/**
 * Pauses the targets while the page is hidden or does not have the focus, and
 * resumes them once it is visible and focused again. It also starts them: each
 * target is resumed at once, or paused if the page is already hidden. Returns a
 * function that stops listening and leaves the targets as they are.
 */
export function createPauseController({
  page,
  isHidden,
  targets,
}: PauseControllerOptions): () => void {
  // Not read from document.hasFocus(): a game that loads in a window without
  // the focus would then stand still until the player taps it.
  let unfocused = false;
  let paused: boolean | undefined;

  function update() {
    const shouldPause = isHidden() || unfocused;
    if (shouldPause === paused) {
      return;
    }
    paused = shouldPause;
    for (const target of targets) {
      if (paused) {
        target.pause();
      } else {
        target.resume();
      }
    }
  }

  function onBlur() {
    unfocused = true;
    update();
  }

  function onFocus() {
    unfocused = false;
    update();
  }

  page.document.addEventListener("visibilitychange", update);
  page.window.addEventListener("blur", onBlur);
  page.window.addEventListener("focus", onFocus);
  update();

  return () => {
    page.document.removeEventListener("visibilitychange", update);
    page.window.removeEventListener("blur", onBlur);
    page.window.removeEventListener("focus", onFocus);
  };
}

/** Silences everything that plays through the audio context while paused. */
export function audioPauseTarget(
  context: Pick<AudioContext, "suspend" | "resume">,
): PauseTarget {
  return {
    // Not waited for: the browser carries out the calls in order.
    pause: () => void context.suspend(),
    resume: () => void context.resume(),
  };
}
