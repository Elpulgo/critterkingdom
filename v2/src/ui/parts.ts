import { AssetError } from "../assets/assetError";
import type { AssetUrl } from "./theme";

/** MouseEvent.button for the left button, a finger and the tip of a pen. */
export const MAIN_BUTTON = 0;

/** The icon that stands in for one without a picture. */
const UNKNOWN_ICON = "star";

/** The portrait that every villager has. */
export const NEUTRAL_FACE = "neutral";

export function createPart(
  className: string,
  ...children: Node[]
): HTMLElement {
  const part = document.createElement("div");
  part.className = className;
  part.append(...children);
  return part;
}

/** Makes a part of a text or a button, where a div may not be. */
export function createSpan(className: string, text = ""): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

/** Makes a picture without a name: the text beside it says what it shows. */
export function createPicture(className: string): HTMLImageElement {
  const picture = document.createElement("img");
  picture.className = className;
  picture.alt = "";
  return picture;
}

/**
 * Makes a button that shows no text, with a name for a screen reader. It presses
 * as soon as a finger or the left mouse button goes down on it.
 */
export function createButton(
  name: string,
  className: string,
  onPress: () => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.setAttribute("aria-label", name);
  // Browsers send no click for a finger that taps while another one is down, as
  // when the player leads the critter with the other hand.
  button.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button === MAIN_BUTTON) {
      onPress();
    }
  });
  button.addEventListener("click", (event) => {
    // A click by a pointer counts its clicks from 1, and has pressed already. A
    // keyboard or a screen reader sends 0.
    if (event.detail === 0) {
      onPress();
    }
  });
  return button;
}

/**
 * Makes a button that waits for the click instead of the finger going down. It is
 * for a button that changes what is on the screen: the click that ends the tap
 * would otherwise press what has come under the finger.
 */
export function createClickButton(
  className: string,
  onPress: () => void,
  ...content: Node[]
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `${className} button`;
  button.append(...content);
  button.addEventListener("click", () => onPress());
  return button;
}

/**
 * Makes a screen ignore the click of a tap that did not begin on the part that it
 * ends on. A tap that opens the screen, or that is under way when the screen opens
 * by itself, can end on a button that came up under the finger. Call it before the
 * screen gets click listeners of its own. It returns a function that forgets the
 * last tap: call that when the same screen opens again.
 */
export function ignoreStrayClicks(screen: HTMLElement): () => void {
  /** What the last pointer to go down on this screen went down on. */
  let pressedOn: Element | null = null;

  screen.addEventListener("pointerdown", ({ target }) => {
    pressedOn = pressablePart(target as Element);
  });
  screen.addEventListener(
    "click",
    (event) => {
      // A click without a pointer has a detail of 0, and always counts.
      if (
        event.detail > 0 &&
        pressablePart(event.target as Element) !== pressedOn
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    // Before the listeners of the buttons in it.
    { capture: true },
  );
  return () => {
    pressedOn = null;
  };
}

/** The button that this is in, or else the part itself. */
function pressablePart(part: Element): Element {
  return part.closest("button") ?? part;
}

/** Calls onClose when Esc is pressed in a screen, which the game does not see. */
export function closeOnEscape(element: HTMLElement, onClose: () => void) {
  element.addEventListener("keydown", (event) => {
    if (event.code !== "Escape") {
      return;
    }
    // The game listens on the page, and would open the backpack.
    event.stopPropagation();
    // A repeat is from the press that opened the screen.
    if (!event.repeat) {
      onClose();
    }
  });
}

/** Where the picture of an icon is: a star for an icon without any. */
export function iconUrl(url: AssetUrl, icon: string): string {
  try {
    return url(`sprites/ui/icons/${icon}_64.png`);
  } catch (error) {
    if (!(error instanceof AssetError) || icon === UNKNOWN_ICON) {
      throw error;
    }
    return iconUrl(url, UNKNOWN_ICON);
  }
}

/** Where the villager's portrait is: the neutral one for a face without any. */
export function portraitUrl(url: AssetUrl, npc: string, face: string): string {
  try {
    return url(`sprites/portraits/${npc}_${face}.png`);
  } catch (error) {
    if (!(error instanceof AssetError) || face === NEUTRAL_FACE) {
      throw error;
    }
    return portraitUrl(url, npc, NEUTRAL_FACE);
  }
}
