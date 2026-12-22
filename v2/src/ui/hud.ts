import { AssetError } from "../assets/assetError";
import { Rect, Vec } from "../rules/geom/geom";
import { type Arrow, ARROW_RADIUS } from "../rules/ui/arrow";
import { bubbleBox } from "../rules/ui/bubbleLayout";
import { hudLayout, type OverlaySize } from "../rules/ui/hudLayout";
import { type TrackerRow, trackerRowBoxes } from "../rules/ui/tracker";
import type { AssetUrl } from "./theme";

/** MouseEvent.button for the left button. */
const LEFT_BUTTON = 0;

/** The icon of a quest step whose own icon has no picture. */
const UNKNOWN_ICON = "star";

const SVG = "http://www.w3.org/2000/svg";
/**
 * The guide arrow as v1 draws it, pointing right: 44 CSS pixels long, with a
 * head 40 wide and a tail 18 wide. Its centre is at 0,0.
 */
const ARROW_SHAPE = "M22 0 0 20 0 9 -22 9 -22 -9 0 -9 0 -20Z";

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
   * Shows a row in the quest tracker for each of these, from the top, or hides
   * the tracker without any.
   */
  showQuests(rows: readonly TrackerRow[]): void;
  /**
   * Shows the speech bubble above a head at this point of the overlay, in CSS
   * pixels, or hides it without one. Made to be called on every frame.
   */
  showBubble(head: Vec | undefined): void;
  /**
   * Shows the guide arrow at this place of the overlay, in CSS pixels, or hides
   * it without one. Made to be called on every frame.
   */
  showArrow(arrow: Arrow | undefined): void;
  /** Places the parts in an overlay of this size, in CSS pixels. */
  resize(size: OverlaySize): void;
}

/**
 * Makes what is always on the screen while the player walks around: the petals,
 * the paw button, the backpack button and the quest tracker. The speech bubble
 * over a villager and the guide arrow are under them. It shows no petals before
 * the first update, no quests before the first showQuests, and has no places for
 * the parts before the first resize.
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
  tracker.className = "hud-tracker";
  tracker.dataset.slot = "quest-tracker";
  tracker.hidden = true;

  const bubble = createPicture(url("sprites/ui/icons/speech_64.png"));
  bubble.className = "hud-bubble";
  bubble.hidden = true;

  const { arrow, arrowDrawing } = createArrow();

  const element = document.createElement("div");
  // The bubble and the arrow first, so that they never cover a button.
  element.append(bubble, arrow, petalRow, tracker, backpack, paw);

  let maxPetals = 0;
  let questRows: HTMLElement[] = [];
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
    // The rows are in the tracker's element, so their places start at its corner.
    const { min, max } = layout.tracker;
    const slot = new Rect(new Vec(0, 0), max.sub(min));
    trackerRowBoxes(slot, questRows.length).forEach((box, i) =>
      place(questRows[i], box),
    );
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
    showQuests(rows) {
      questRows = rows.map((row) => createQuestRow(url, row));
      tracker.replaceChildren(...questRows);
      tracker.hidden = rows.length === 0;
      layOut();
    },
    showBubble(head) {
      bubble.hidden = !head || !size;
      if (head && size) {
        place(bubble, bubbleBox(head, size));
      }
    },
    showArrow(shown) {
      arrow.hidden = !shown;
      if (shown) {
        const reach = new Vec(ARROW_RADIUS, ARROW_RADIUS);
        place(arrow, new Rect(shown.pos.sub(reach), shown.pos.add(reach)));
        arrow.classList.toggle("hud-arrow-hovering", shown.over);
        arrowDrawing.style.transform = `rotate(${shown.angle}rad)`;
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

function createQuestRow(
  url: AssetUrl,
  { icon, counter }: TrackerRow,
): HTMLElement {
  const row = document.createElement("div");
  row.className = "hud-quest panel";
  row.append(createPicture(stepIconUrl(url, icon)), counter);
  return row;
}

/**
 * Makes the hidden guide arrow, with the drawing in it that turns. The arrow
 * itself never turns, so that it bobs and casts its shadow straight down.
 */
function createArrow() {
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", ARROW_SHAPE);
  const arrowDrawing = document.createElementNS(SVG, "svg");
  const size = 2 * ARROW_RADIUS;
  arrowDrawing.setAttribute(
    "viewBox",
    `${-ARROW_RADIUS} ${-ARROW_RADIUS} ${size} ${size}`,
  );
  // The quest tracker tells a screen reader what there is to do.
  arrowDrawing.setAttribute("aria-hidden", "true");
  arrowDrawing.append(path);

  const arrow = document.createElement("div");
  arrow.className = "hud-arrow";
  arrow.hidden = true;
  arrow.append(arrowDrawing);
  return { arrow, arrowDrawing };
}

/** Where the picture of a quest step's icon is. */
function stepIconUrl(url: AssetUrl, icon: string): string {
  try {
    return url(`sprites/ui/icons/${icon}_64.png`);
  } catch (error) {
    if (!(error instanceof AssetError) || icon === UNKNOWN_ICON) {
      throw error;
    }
    return stepIconUrl(url, UNKNOWN_ICON);
  }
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
