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
  /** Lets the player press the button; call it when everything has loaded. */
  setReady(): void;
}

/** Makes the start screen: one button, which is disabled until setReady. */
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

  return {
    element: createPart("start", button),
    setReady() {
      button.disabled = false;
    },
  };
}
