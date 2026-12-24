import { Rect, Vec } from "../rules/geom/geom";
import { type Arrow, ARROW_RADIUS } from "../rules/ui/arrow";
import { bubbleBox } from "../rules/ui/bubbleLayout";
import { hudLayout, type OverlaySize } from "../rules/ui/hudLayout";
import { type TrackerRow, trackerRowBoxes } from "../rules/ui/tracker";
import { createButton, createClickButton, iconUrl } from "./parts";
import type { AssetUrl } from "./theme";

const SVG = "http://www.w3.org/2000/svg";
/**
 * The guide arrow as v1 draws it, pointing right: 44 CSS pixels long, with a
 * head 40 wide and a tail 18 wide. Its centre is at 0,0.
 */
const ARROW_SHAPE = "M22 0 0 20 0 9 -22 9 -22 -9 0 -9 0 -20Z";

export interface HudOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Called when the player presses the paw button. */
  onPaw: () => void;
  /** Called when the player presses the backpack button. */
  onBackpack: () => void;
  /** Called when the player presses the gear. */
  onSettings: () => void;
}

/** What the HUD shows of the player. */
export interface HudState {
  /** The petals that are left. */
  readonly petals: number;
  /** The petals of an unhurt player. */
  readonly maxPetals: number;
  /** The stars of the boss that fights the player; left out without one. */
  readonly boss?: {
    /** The stars that it has left. */
    readonly left: number;
    /** The stars of a boss that was not hit yet. */
    readonly total: number;
  };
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
 * the paw button, the backpack button, the gear and the quest tracker, and the
 * stars of a boss while it fights. The speech bubble over a villager and the guide
 * arrow are under them. It shows no petals and no stars before the first update, no
 * quests before the first showQuests, and has no places for the parts before the
 * first resize.
 */
export function createHud({
  url,
  t,
  onPaw,
  onBackpack,
  onSettings,
}: HudOptions): Hud {
  const petalRow = createCountRow("hud-petals");
  const starRow = createCountRow("hud-boss-stars");
  starRow.hidden = true;

  const paw = createButton("Paw", "hud-button hud-paw", onPaw);
  const backpack = createButton("Backpack", "hud-button button", onBackpack);
  backpack.append(createPicture(url("sprites/ui/icons/backpack_64.png")));
  // Unlike the other two it opens its screen at once, so it waits for the click.
  const settings = createClickButton(
    "hud-button",
    onSettings,
    createPicture(url("sprites/ui/icons/gear_64.png")),
  );
  settings.setAttribute("aria-label", t("ui.settings.title"));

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
  element.append(
    bubble,
    arrow,
    petalRow,
    starRow,
    tracker,
    backpack,
    settings,
    paw,
  );

  let maxPetals = 0;
  let bossStars = 0;
  let questRows: HTMLElement[] = [];
  let size: OverlaySize | undefined;

  function layOut() {
    if (!size) {
      return;
    }
    const layout = hudLayout(size, maxPetals, bossStars);
    place(petalRow, layout.petals);
    place(paw, layout.paw);
    place(backpack, layout.backpack);
    place(settings, layout.settings);
    place(tracker, layout.tracker);
    if (layout.bossStars) {
      place(starRow, layout.bossStars);
    }
    // The rows are in the tracker's element, so their places start at its corner.
    const { min, max } = layout.tracker;
    const slot = new Rect(new Vec(0, 0), max.sub(min));
    trackerRowBoxes(slot, questRows.length).forEach((box, i) =>
      place(questRows[i], box),
    );
  }

  /** Shows a full picture for each one left, and an empty one for the others. */
  function showCount(
    row: HTMLElement,
    name: string,
    picture: "petal" | "star",
    left: number,
    total: number,
  ) {
    row.setAttribute("aria-label", `${name}: ${left} of ${total}`);
    row.replaceChildren(
      ...Array.from({ length: total }, (_, i) =>
        createPicture(
          url(`sprites/ui/${picture}_${i < left ? "full" : "empty"}.png`),
        ),
      ),
    );
  }

  return {
    element,
    update(state) {
      showCount(petalRow, "Petals", "petal", state.petals, state.maxPetals);
      maxPetals = state.maxPetals;
      const { left, total } = state.boss ?? { left: 0, total: 0 };
      showCount(starRow, "Boss stars", "star", left, total);
      starRow.hidden = !state.boss;
      bossStars = total;
      // A row is as wide as the most petals or stars it can show.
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

/** Makes a row that is one picture to a screen reader, named after its count. */
function createCountRow(className: string): HTMLElement {
  const row = document.createElement("div");
  row.className = className;
  row.setAttribute("role", "img");
  return row;
}

function createQuestRow(
  url: AssetUrl,
  { icon, counter }: TrackerRow,
): HTMLElement {
  const row = document.createElement("div");
  row.className = "hud-quest panel";
  row.append(createPicture(iconUrl(url, icon)), counter);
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
