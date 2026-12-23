import {
  hint,
  type StickerBook,
  type StickerEntry,
} from "../rules/ui/stickerBook";
import { createHabitatIcon } from "./habitatIcons";
import { createPart, createPicture, iconUrl } from "./parts";
import type { AssetUrl } from "./theme";

export interface StickerBookViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Called with the species id of the critter that is to be the companion. */
  onFollow: (id: string) => void;
  /** Called when the companion is to stay home. */
  onStay: () => void;
}

/** The Sticker Book, to be placed in whatever opens it. */
export interface StickerBookView {
  readonly element: HTMLElement;
  /** Shows this book from its start: the grid, scrolled to the top. */
  open(book: StickerBook): void;
  /**
   * Shows this book in place of the one before; call it on every change. A
   * sticker that is open stays open.
   */
  show(book: StickerBook): void;
}

/**
 * Makes the Sticker Book: a grid with a button for each species, and a page for
 * the one that is pressed. It is empty before the first open or show.
 */
export function createStickerBookView({
  url,
  t,
  onFollow,
  onStay,
}: StickerBookViewOptions): StickerBookView {
  const element = createPart("stickers");

  let book: StickerBook = { entries: [], progress: "" };
  /** The species whose page is open; undefined on the grid. */
  let openId: string | undefined;
  let grid = createPart("stickers-grid");
  /** How far the grid was scrolled when it was last taken off the screen. */
  let gridScroll = 0;

  /** Shows these parts. If the focus was in the book, it goes to focus. */
  function turnTo(parts: HTMLElement[], focus: HTMLElement | undefined) {
    const hadFocus = element.contains(document.activeElement);
    element.replaceChildren(...parts);
    if (hadFocus) {
      // What had it is gone, and without the focus in here, Esc would no longer
      // reach the screen that the book is in.
      focus?.focus();
    }
  }

  /** Shows the grid, with the focus on the sticker that was open, if any. */
  function showGrid() {
    const tiles = book.entries.map(createTile);
    const opened = book.entries.findIndex(({ id }) => id === openId);
    openId = undefined;
    const progress = createPart("stickers-progress");
    progress.textContent = book.progress;
    grid = createPart("stickers-grid", ...tiles);
    turnTo([progress, grid], tiles[Math.max(opened, 0)]);
    grid.scrollTop = gridScroll;
  }

  function createTile(entry: StickerEntry): HTMLButtonElement {
    const tile = createButton("stickers-tile", () => {
      gridScroll = grid.scrollTop;
      openId = entry.id;
      const { parts, back } = createPage(entry);
      turnTo(parts, back);
    });
    tile.setAttribute(
      "aria-label",
      entry.unlocked ? entry.name : t("ui.sticker.unknown"),
    );
    tile.append(createSticker(entry, "stickers-picture"));
    if (entry.companion) {
      tile.append(createIcon("heart", "stickers-badge"));
    }
    return tile;
  }

  /** Makes the page of one species: all about it, or the hint of a silhouette. */
  function createPage(entry: StickerEntry) {
    const { name, habitat, snackIcon, snackName, fact } = entry.unlocked
      ? entry
      : hint(entry, t("ui.sticker.unknown"));

    const back = createButton("stickers-back", showGrid);
    // Named after where it leads, because the string tables have no "Back".
    back.setAttribute("aria-label", t("ui.backpack.stickers"));
    const arrow = createPicture("stickers-back-arrow");
    arrow.src = url("sprites/ui/arrow_next.png");
    back.append(arrow);

    const words = createPart(
      "stickers-words",
      createSpan("stickers-name", name),
      createSpan(
        "stickers-likes",
        createHabitatIcon(habitat, "stickers-icon"),
        t(`habitat.${habitat}`),
      ),
      createSpan(
        "stickers-likes",
        createIcon(snackIcon, "stickers-icon"),
        snackName,
      ),
      createSpan("stickers-fact", fact),
    );
    const page = createPart(
      "stickers-page",
      createSticker(entry, "stickers-large"),
      words,
    );

    let follow: HTMLButtonElement | undefined;
    if (entry.unlocked) {
      follow = createButton("stickers-follow", () =>
        entry.companion ? onStay() : onFollow(entry.id),
      );
      follow.append(
        createIcon("heart", "stickers-icon"),
        t(entry.companion ? "ui.sticker.stay" : "ui.sticker.follow"),
      );
      words.append(follow);
    }
    return { parts: [back, page], back, follow };
  }

  function createSticker({ id, unlocked }: StickerEntry, className: string) {
    const picture = createPicture(
      unlocked ? className : `${className} stickers-silhouette`,
    );
    picture.src = url(`sprites/stickers/${id}.png`);
    return picture;
  }

  function createIcon(icon: string, className: string) {
    const picture = createPicture(className);
    picture.src = iconUrl(url, icon);
    return picture;
  }

  return {
    element,
    open(newBook) {
      book = newBook;
      openId = undefined;
      gridScroll = 0;
      showGrid();
    },
    show(newBook) {
      book = newBook;
      const open = book.entries.find(({ id }) => id === openId);
      if (open) {
        // The book changes because of the follow button, which keeps the focus.
        const { parts, follow, back } = createPage(open);
        turnTo(parts, follow ?? back);
      } else {
        gridScroll = grid.scrollTop;
        showGrid();
      }
    },
  };
}

function createButton(
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `${className} button`;
  // Not when the finger goes down, as it may be there to scroll the book.
  button.addEventListener("click", onClick);
  return button;
}

function createSpan(
  className: string,
  ...content: (Node | string)[]
): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = className;
  span.append(...content);
  return span;
}
