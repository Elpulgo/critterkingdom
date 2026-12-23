import { createPart } from "./parts";
import type { GameScreen } from "./screens";

export interface StartScreenOptions {
  /** The text on the button, in the player's language. */
  label: string;
  /** Called once, when the player presses the button of a game that is ready. */
  onStart: () => void;
}

/** The screen that the game waits behind until the player starts it. */
export interface StartScreen extends GameScreen {
  /** Shows how much has loaded, from 0 to 1. */
  setProgress(fraction: number): void;
  /**
   * Lets the player press the button, and takes the progress bar away for good;
   * call it when everything has loaded.
   */
  setReady(): void;
}

/**
 * Makes the start screen: one button, which is disabled until setReady, with a
 * progress bar under it until then.
 */
export function createStartScreen({
  label,
  onStart,
}: StartScreenOptions): StartScreen {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "start-button button";
  button.textContent = label;
  button.disabled = true;
  // A child can tap again before the game has taken the screen away.
  button.addEventListener("click", () => onStart(), { once: true });

  const barFill = createPart("start-progress-fill");
  const bar = createPart("start-progress", barFill);
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", "Loading");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "100");

  function setProgress(fraction: number) {
    const percent = Math.round(Math.min(Math.max(fraction, 0), 1) * 100);
    bar.setAttribute("aria-valuenow", String(percent));
    barFill.style.width = `${percent}%`;
  }
  setProgress(0);

  return {
    element: createPart("start", button, bar),
    setProgress,
    setReady() {
      bar.hidden = true;
      button.disabled = false;
    },
  };
}
