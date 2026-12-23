import { Fields } from "../content/fields";
import type { Catalog } from "./catalog";
import { Inventory } from "./inventory";

/**
 * Everything in an inventory that a save keeps. It is a plain JSON value in
 * the shape v1 saves, with the chosen weapon added.
 */
export interface InventoryState {
  /** How many are held, by item id. */
  readonly items: Readonly<Record<string, number>>;
  /** The unlocked stickers' ids, in the order they were unlocked. */
  readonly stickers: readonly string[];
  /** The companion's id; empty without one. */
  readonly companion: string;
  /**
   * The granted weapons' ids, in the order they were first granted. The Stick,
   * which is owned from the start, is not listed.
   */
  readonly weapons: readonly string[];
  /** The chosen weapon's id; left out when none is chosen. */
  readonly weapon?: string;
  /** The worn hat's item id; left out when none is worn. */
  readonly hat?: string;
}

/**
 * The state of the inventory, for restoreInventory. Later changes to the
 * inventory do not show in it.
 */
export function snapshot(inventory: Inventory): InventoryState {
  const weapon = inventory.chosenWeapon();
  const hat = inventory.hat();
  return {
    items: Object.fromEntries(
      inventory.items().map(({ item, count }) => [item.id, count]),
    ),
    stickers: inventory.stickers(),
    companion: inventory.companion() ?? "",
    weapons: inventory.weapons(),
    ...(weapon !== undefined && { weapon }),
    ...(hat !== undefined && { hat }),
  };
}

/**
 * An inventory for the items in the catalog that holds what the state says. The
 * state is an InventoryState as read from a save; a field that is absent or
 * null counts as empty, as v1 saves null for no weapons. Zero counts and
 * repeated sticker and weapon ids are dropped.
 *
 * Throws an InventoryError for an item not in the catalog ("unknown-item"), a
 * negative count ("invalid-count"), a worn hat that is not a hat of the catalog
 * ("not-a-hat") or not held ("not-enough") and a chosen weapon that is not owned
 * ("not-owned"), and an Error that names the field for one of the wrong JSON
 * type.
 */
export function restoreInventory(catalog: Catalog, state: unknown): Inventory {
  const saved = new Fields(state, "inventory");
  const inventory = new Inventory(catalog);
  const items = saved.object("items");
  for (const id of items.names()) {
    const count = items.wholeNumber(id);
    // Only a known item may have a zero count: add refuses the others.
    if (count !== 0 || !catalog.item(id)) {
      inventory.add(id, count);
    }
  }
  for (const id of saved.texts("stickers")) {
    inventory.unlockSticker(id);
  }
  const companion = saved.text("companion");
  if (companion) {
    inventory.setCompanion(companion);
  }
  for (const id of saved.texts("weapons")) {
    inventory.grantWeapon(id);
  }
  // Only after the weapons: granting one ends the choice.
  const weapon = saved.text("weapon");
  if (weapon) {
    inventory.equip(weapon);
  }
  const hat = saved.text("hat");
  if (hat) {
    inventory.wear(hat);
  }
  return inventory;
}
