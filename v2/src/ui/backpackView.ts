import type { BackpackTile } from "../rules/ui/backpack";
import {
  createButton,
  createPart,
  createPicture,
  iconUrl,
  MAIN_BUTTON,
} from "./parts";
import type { GameScreen } from "./screens";
import type { AssetUrl } from "./theme";

export interface BackpackViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Called with the id of the hat or the weapon that the player picks. */
  onTile: (id: string) => void;
  /**
   * Called when the player presses the close button, Esc or the screen outside
   * the panel. The view does not take itself off the screen.
   */
  onClose: () => void;
}

/** The screen that shows what the critter carries. */
export interface BackpackView extends GameScreen {
  /** Shows these tiles in place of the ones before; call it on every change. */
  show(tiles: readonly BackpackTile[]): void;
}

/** A tile on the screen, and what sets its count and its mark. */
interface TilePart {
  readonly element: HTMLElement;
  update(tile: BackpackTile): void;
}

/**
 * Makes the backpack screen: a panel with a title, a close button and a tile for
 * each thing. Hats and weapons are buttons, other items are only shown. Its
 * element fills the screens layer, so that a tap outside the panel counts. It
 * has no tiles before the first show.
 */
export function createBackpackView({
  url,
  t,
  onTile,
  onClose,
}: BackpackViewOptions): BackpackView {
  const close = createButton(
    t("ui.backpack.close"),
    "backpack-close button",
    onClose,
  );
  close.append(createSpan("dialogue-icon dialogue-cross"));

  const list = createPart("backpack-tiles");
  const panel = createPart(
    "backpack-panel panel",
    createPart(
      "backpack-header",
      createSpan("backpack-title", t("ui.backpack.title")),
      close,
    ),
    list,
  );
  const element = createPart("backpack", panel);

  element.addEventListener("pointerdown", ({ target, button }) => {
    if (button === MAIN_BUTTON && !panel.contains(target as Node)) {
      onClose();
    }
  });
  element.addEventListener("keydown", (event) => {
    if (event.code !== "Escape") {
      return;
    }
    // The game listens on the page, and would open the backpack again.
    event.stopPropagation();
    // A repeat is from the press that opened the backpack.
    if (!event.repeat) {
      onClose();
    }
  });

  let shownIds: string[] | undefined;
  let parts: TilePart[] = [];

  function createTile({ id, kind, name, icon }: BackpackTile): TilePart {
    const picture = createPicture("backpack-picture");
    picture.src = iconUrl(url, icon);
    const countPart = createSpan("backpack-count");
    const content = [picture, createSpan("backpack-name", name), countPart];
    const showCount = (count: number) => {
      countPart.textContent = count > 1 ? `×${count}` : "";
    };

    if (kind === "item") {
      return {
        element: createPart("backpack-item", ...content),
        update: ({ count }) => showCount(count),
      };
    }

    const mark = createSpan("backpack-mark");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "backpack-tile button";
    button.append(...content, mark);
    // Not when the finger goes down, as it may be there to scroll the tiles.
    button.addEventListener("click", () => onTile(id));
    return {
      element: button,
      update({ count, active }) {
        showCount(count);
        button.setAttribute("aria-pressed", String(active));
        const markKey =
          kind === "hat" ? "ui.backpack.worn" : "ui.backpack.in_use";
        mark.textContent = active ? t(markKey) : "";
      },
    };
  }

  function createTiles(tiles: readonly BackpackTile[]) {
    const hadFocus = list.contains(document.activeElement);
    shownIds = tiles.map(({ id }) => id);
    parts = tiles.map(createTile);
    list.replaceChildren(...parts.map((part) => part.element));
    if (tiles.every(({ kind }) => kind === "weapon")) {
      const empty = createPart("backpack-empty");
      empty.textContent = t("ui.backpack.empty");
      list.prepend(empty);
    }
    if (hadFocus) {
      // Without the focus in here, Esc would no longer reach the screen.
      element.focus();
    }
  }

  return {
    element,
    show(tiles) {
      // The same tiles stay, so that the one just pressed keeps the focus.
      if (
        tiles.length !== shownIds?.length ||
        tiles.some(({ id }, i) => id !== shownIds?.[i])
      ) {
        createTiles(tiles);
      }
      tiles.forEach((tile, i) => parts[i].update(tile));
    },
  };
}

function createSpan(className: string, text = ""): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}
