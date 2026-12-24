import type { Species } from "../critter/species";
import type { Lang } from "../i18n/i18n";
import type { Inventory } from "../inventory/inventory";

/** One sticker that can hang on a wall, as the sticker picker offers it. */
export interface StickerChoice {
  readonly id: string;
  /** The name in the player's language, or a question mark while it is locked. */
  readonly name: string;
  /** Whether the player has it. A locked one cannot be chosen. */
  readonly unlocked: boolean;
}

/**
 * Every one of the drawn sticker ids: first those of the species, in their order,
 * then the others by id, such as the reward of a quest. A species without a
 * drawing is left out. The species are named in lang, and t gives the other names.
 */
export function stickerChoices(
  species: readonly Species[],
  drawn: readonly string[],
  inventory: Pick<Inventory, "hasSticker">,
  lang: Lang,
  t: (key: string) => string,
): StickerChoice[] {
  const names = new Map(species.map(({ id, name }) => [id, name[lang]]));
  const ids = [
    ...[...names.keys()].filter((id) => drawn.includes(id)),
    ...drawn.filter((id) => !names.has(id)).sort(),
  ];
  return ids.map((id) => {
    const unlocked = inventory.hasSticker(id);
    const name = unlocked
      ? (names.get(id) ?? t(`sticker.${id}`))
      : t("ui.sticker.unknown");
    return { id, name, unlocked };
  });
}
