import type { Rect, Vec } from "../rules/geom/geom";
import { bubbleBox } from "../rules/ui/bubbleLayout";
import { hudLayout, type OverlaySize } from "../rules/ui/hudLayout";
import type { AssetUrl } from "./theme";

/** MouseEvent.button for the left button. */
const LEFT_BUTTON = 0;

export interface HudOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Called when the player presses the paw button. */
  onPaw: () => void;
  /** Called when the player presses the backpack button. */
  onBackpack: () => void;
}

/** What the HUD shows of the player. */
export interface HudState {
  /** The petals that are left. */
  readonly petals: number;
  /** The petals of an unhurt player. */
  readonly maxPetals: number;
}

export interface Hud {
  /** The element to put in the HUD layer of the overlay. */
  readonly element: HTMLElement;
  /** Shows the state of the player. */
  update(state: HudState): void;
  /**
   * Shows the speech bubble above a head at this point of the overlay, in CSS
   * pixels, or hides it without one. Made to be called on every frame.
   */
  showBubble(head: Vec | undefined): void;
  /** Places the parts in an overlay of this size, in CSS pixels. */
  resize(size: OverlaySize): void;
}

/**
 * Makes what is always on the screen while the player walks around: the petals,
 * the paw button, the backpack button and a hidden slot for the quest tracker.
 * The speech bubble over a villager is under them. It shows no petals before the
 * first update, and has no places for the parts before the first resize.
 */
export function createHud({ url, onPaw, onBackpack }: HudOptions): Hud {
  const petalRow = document.createElement("div");
  petalRow.className = "hud-petals";
  // One picture to a screen reader, named after the count.
  petalRow.setAttribute("role", "img");

  const paw = createButton("Paw", "hud-button hud-paw", onPaw);
  const backpack = createButton("Backpack", "hud-button button", onBackpack);
  backpack.append(createPicture(url("sprites/ui/icons/backpack_64.png")));

  const tracker = document.createElement("div");
  tracker.className = "hud-tracker panel";
  tracker.dataset.slot = "quest-tracker";
  tracker.hidden = true;

  const bubble = createPicture(url("sprites/ui/icons/speech_64.png"));
  bubble.className = "hud-bubble";
  bubble.hidden = true;

  const element = document.createElement("div");
  // First, so that it never covers a button.
  element.append(bubble, petalRow, tracker, backpack, paw);

  let maxPetals = 0;
  let size: OverlaySize | undefined;

  function layOut() {
    if (!size) {
      return;
    }
    const layout = hudLayout(size, maxPetals);
    place(petalRow, layout.petals);
    place(paw, layout.paw);
    place(backpack, layout.backpack);
    place(tracker, layout.tracker);
  }

  return {
    element,
    update(state) {
      petalRow.setAttribute(
        "aria-label",
        `Petals: ${state.petals} of ${state.maxPetals}`,
      );
      petalRow.replaceChildren(
        ...Array.from({ length: state.maxPetals }, (_, i) =>
          createPicture(
            url(`sprites/ui/petal_${i < state.petals ? "full" : "empty"}.png`),
          ),
        ),
      );
      maxPetals = state.maxPetals;
      // The row is as wide as the most petals it can show.
      layOut();
    },
    showBubble(head) {
      bubble.hidden = !head || !size;
      if (head && size) {
        place(bubble, bubbleBox(head, size));
      }
    },
    resize(newSize) {
      size = newSize;
      layOut();
    },
  };
}

function createButton(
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
    if (event.pointerType !== "mouse" || event.button === LEFT_BUTTON) {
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

/** Makes a picture without a name: what it is in has one. */
function createPicture(src: string): HTMLImageElement {
  const picture = document.createElement("img");
  picture.src = src;
  picture.alt = "";
  return picture;
}

function place(part: HTMLElement, { min, max }: Rect) {
  Object.assign(part.style, {
    left: `${min.x}px`,
    top: `${min.y}px`,
    width: `${max.x - min.x}px`,
    height: `${max.y - min.y}px`,
  });
}
