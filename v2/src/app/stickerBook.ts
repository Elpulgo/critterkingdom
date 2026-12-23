import type { Species } from "../rules/critter/species";
import type { Lang } from "../rules/i18n/i18n";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Session } from "../rules/session/session";
import { stickerBook } from "../rules/ui/stickerBook";
import type { StickerBookView } from "../ui/stickerBookView";

export interface StickerBookOptions {
  /** Knows who is befriended, and who the companion is. */
  session: Pick<
    Session,
    "stickers" | "companion" | "setCompanion" | "clearCompanion"
  >;
  /** Every species of critter in the game, in the order to show them. */
  species: readonly Species[];
  /** Has the snacks that the species like. */
  items: ItemCatalog;
  /** The player's language, for the names and the facts. */
  lang: Lang;
  /** Shows the book; its follow button goes to follow and stay. */
  view: StickerBookView;
}

/** The player's Sticker Book, to be placed in whatever opens it. */
export interface StickerBookPages {
  /** What the book is shown in. It is empty before the first open. */
  readonly element: HTMLElement;
  /** Shows the book from its start, as the session has it now. */
  open(): void;
  /** Makes the befriended critter with this species id the companion. */
  follow(speciesId: string): void;
  /** Sends the companion home. */
  stay(): void;
}

/** Makes the Sticker Book of a game. */
export function createStickerBook({
  session,
  species,
  items,
  lang,
  view,
}: StickerBookOptions): StickerBookPages {
  function book() {
    const stickers = new Set(session.stickers());
    return stickerBook(
      species,
      (id) => stickers.has(id),
      session.companion(),
      items,
      lang,
    );
  }

  return {
    element: view.element,
    open: () => view.open(book()),
    follow(speciesId) {
      session.setCompanion(speciesId);
      view.show(book());
    },
    stay() {
      session.clearCompanion();
      view.show(book());
    },
  };
}
