import type { Species } from "../rules/critter/species";
import type { Lang } from "../rules/i18n/i18n";
import type { ItemKey, Session } from "../rules/session/session";
import { stickerChoices } from "../rules/ui/stickerPicker";
import type { Screens } from "../ui/screens";
import type { StickerPickerView } from "../ui/stickerPickerView";

export interface DecoratorOptions {
  /** Says which stickers the player has, and keeps what hangs on the walls. */
  session: Pick<Session, "inventory" | "decorate" | "decoration">;
  /** Every species of critters.json, in its order. */
  species: readonly Species[];
  /** The ids of every sticker that has a drawing. */
  stickerIds: readonly string[];
  /** The player's language, for the names of the species. */
  lang: Lang;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Where the sticker picker opens. */
  screens: Screens;
  /** Shows the stickers; its taps go to pick and close. */
  view: StickerPickerView;
}

/** Lets the player hang stickers on the wall slots, with the sticker picker. */
export interface Decorator {
  /** Opens the picker for this wall slot, unless a screen is open. */
  open(slot: ItemKey): void;
  /**
   * Hangs the sticker with this id on the slot that the picker is open for, or
   * takes down the one there for "", and closes the picker.
   */
  pick(id: string): void;
  /** Closes the picker, if it is open, and changes nothing. */
  close(): void;
  /** Whether the picker is open. */
  isOpen(): boolean;
}

/** Makes the decorator, with the picker closed. */
export function createDecorator({
  session,
  species,
  stickerIds,
  lang,
  t,
  screens,
  view,
}: DecoratorOptions): Decorator {
  /** The wall slot that the picker is open for. */
  let slot: ItemKey | undefined;

  function close() {
    if (slot) {
      slot = undefined;
      screens.hide();
    }
  }

  return {
    open(wallSlot) {
      if (screens.isOpen()) {
        return;
      }
      slot = wallSlot;
      const inventory = session.inventory();
      view.show(
        stickerChoices(species, stickerIds, inventory, lang, t),
        session.decoration(wallSlot),
      );
      screens.show(view);
    },
    pick(id) {
      if (slot) {
        session.decorate(slot, id);
        close();
      }
    },
    close,
    isOpen: () => slot !== undefined,
  };
}
