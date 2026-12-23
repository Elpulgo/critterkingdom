import type { Lang } from "../rules/i18n/i18n";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Session } from "../rules/session/session";
import { type BackpackTile, backpackTiles } from "../rules/ui/backpack";
import type { BackpackView } from "../ui/backpackView";
import type { Screens } from "../ui/screens";

export interface BackpackOptions {
  /** Holds what the backpack shows, and wears and equips it. */
  session: Pick<Session, "inventory" | "wearHat" | "takeOffHat" | "equip">;
  catalog: ItemCatalog;
  /** The player's language, for the names of the items. */
  lang: Lang;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Where the backpack opens. */
  screens: Screens;
  /** Shows the backpack; its taps go to tap and close. */
  view: BackpackView;
  /** Hears of the worn hat, undefined for none, after a tap on a hat. */
  onHat: (id: string | undefined) => void;
}

/** The player's backpack, which opens over the game. */
export interface Backpack {
  /**
   * Opens the backpack, on its items, when it is asked for and no screen is
   * open. While it is open, it brings the tiles up to date: the critter can still
   * pick something up at the end of a walk. Call it last in a tick, so that it
   * does not open over a conversation or a celebration that opens in the same
   * tick.
   */
  update(asked: boolean): void;
  /**
   * Takes a tap on the tile of a hat or a weapon: puts the hat on, or takes it
   * off when it is worn, or has the critter use the weapon.
   */
  tap(id: string): void;
  /** Closes the backpack, if it is open. */
  close(): void;
  /** Whether the backpack is open. */
  isOpen(): boolean;
}

/** Makes the backpack, closed. */
export function createBackpack({
  session,
  catalog,
  lang,
  t,
  screens,
  view,
  onHat,
}: BackpackOptions): Backpack {
  let open = false;
  let shown: readonly BackpackTile[] = [];

  function showTiles() {
    const tiles = backpackTiles(session.inventory(), catalog, lang, t);
    if (!sameTiles(tiles, shown)) {
      view.show(tiles);
      shown = tiles;
    }
  }

  function toggleHat(id: string) {
    if (session.inventory().hat() === id) {
      session.takeOffHat();
    } else {
      session.wearHat(id);
    }
    onHat(session.inventory().hat());
  }

  return {
    update(asked) {
      if (open) {
        showTiles();
      } else if (asked && !screens.isOpen()) {
        showTiles();
        view.turnToItems();
        screens.show(view);
        open = true;
      }
    },
    tap(id) {
      if (catalog.isHat(id)) {
        toggleHat(id);
      } else {
        session.equip(id);
      }
      showTiles();
    },
    close() {
      if (open) {
        open = false;
        screens.hide();
      }
    },
    isOpen: () => open,
  };
}

/** Whether two lists show the same; the name and the icon follow from the id. */
function sameTiles(
  a: readonly BackpackTile[],
  b: readonly BackpackTile[],
): boolean {
  return (
    a.length === b.length &&
    a.every(
      ({ id, count, active }, i) =>
        id === b[i].id && count === b[i].count && active === b[i].active,
    )
  );
}
