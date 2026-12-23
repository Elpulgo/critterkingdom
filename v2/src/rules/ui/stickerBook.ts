import type { Species } from "../critter/species";
import type { Lang } from "../i18n/i18n";
import type { Catalog } from "../inventory/catalog";

/** One critter species as the Sticker Book shows it. */
export interface StickerEntry {
  /** The species id, which is also the id of its sticker. */
  readonly id: string;
  /** Its name; its id when it has none in the player's language. */
  readonly name: string;
  /** The kind of place it lives in, such as "pond". */
  readonly habitat: string;
  /** The icon of the snack it likes; empty for one the catalog does not know. */
  readonly snackIcon: string;
  /** The name of that snack; its item id when the catalog does not know it. */
  readonly snackName: string;
  /** A fun fact; empty when it has none in the player's language. */
  readonly fact: string;
  /** Whether the player has befriended it; otherwise it is a silhouette. */
  readonly unlocked: boolean;
  /** Whether it is the player's companion now. */
  readonly companion: boolean;
}

/** What the Sticker Book shows. */
export interface StickerBook {
  /** One entry per species, in the order of critters.json. */
  readonly entries: readonly StickerEntry[];
  /** The befriended species over all species, such as "2/15". */
  readonly progress: string;
}

/**
 * The Sticker Book over the species, which come in critters.json order. unlocked
 * tells whether the player has the sticker with an id. It is only asked about
 * the species, so the sticker of a quest or a boss neither shows nor counts.
 * companion is the species id of the companion, if there is one, items gives
 * the icons and names of the snacks, and lang is the player's language.
 */
export function stickerBook(
  species: readonly Species[],
  unlocked: (id: string) => boolean,
  companion: string | undefined,
  items: Catalog,
  lang: Lang,
): StickerBook {
  const entries = species.map(({ id, name, habitat, likes, fact }) => {
    const snack = items.item(likes);
    return {
      id,
      name: name[lang] || id,
      habitat,
      snackIcon: snack?.icon ?? "",
      snackName: snack?.name[lang] ?? likes,
      fact: fact[lang],
      unlocked: unlocked(id),
      companion: id === companion,
    };
  });
  const befriended = entries.filter((entry) => entry.unlocked).length;
  return { entries, progress: `${befriended}/${entries.length}` };
}

/**
 * The entry as the hint of a silhouette shows it: with unknown, such as "?",
 * for its name, and without the fact and the name of the snack. The habitat and
 * the snack's icon stay, so that a child learns where to look and what to bring.
 */
export function hint(entry: StickerEntry, unknown: string): StickerEntry {
  return { ...entry, name: unknown, fact: "", snackName: "" };
}
