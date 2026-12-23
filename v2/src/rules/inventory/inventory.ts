import { OWNED_FROM_START } from "../combat/weapons";
import type { Ability, Catalog, Item } from "./catalog";

/** Why the inventory refused a change. */
export type InventoryErrorCode =
  "unknown-item" | "invalid-count" | "not-enough" | "not-a-hat" | "not-owned";

/** Says why the inventory refused a change; callers go by the code. */
export class InventoryError extends Error {
  override readonly name = "InventoryError";
  readonly code: InventoryErrorCode;

  constructor(code: InventoryErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** A held item and how many of it the player holds. */
export interface Stack {
  readonly item: Item;
  readonly count: number;
}

/**
 * What the player carries. Stickers, companion and weapons are ids that are
 * not checked against the item catalog: they come from critter, quest and
 * combat data.
 */
export class Inventory {
  private readonly catalog: Catalog;
  /** How many are held, by item id; no entry means none. */
  private readonly counts: Map<string, number>;
  private readonly unlockedStickers = new Set<string>();
  private readonly ownedWeapons = new Set<string>();
  private chosenCompanion: string | undefined;
  /** The weapon the player chose; one that is chosen is always owned. */
  private equippedWeapon: string | undefined;
  /** The worn hat's item id; a worn hat is always held. */
  private wornHat: string | undefined;

  /**
   * An inventory for the items in the catalog that holds the given counts, by
   * item id, or nothing. The counts are not checked: an item that is not in the
   * catalog can be counted, but not listed, added to or removed. For counts from
   * a save, use restoreSession, which checks them.
   */
  constructor(catalog: Catalog, counts: Readonly<Record<string, number>> = {}) {
    this.catalog = catalog;
    this.counts = new Map(Object.entries(counts));
  }

  /**
   * Puts count of the item into the inventory. Throws an InventoryError, and
   * changes nothing, for an item not in the catalog ("unknown-item") and for a
   * count that is not a whole number of at least 1 ("invalid-count").
   */
  add(id: string, count: number): void {
    this.check("add", id, count);
    this.counts.set(id, this.count(id) + count);
  }

  /**
   * Takes count of the item out of the inventory, for example to deliver it to
   * a quest. Throws an InventoryError, and changes nothing, where add does and
   * when the player holds fewer than count ("not-enough"). Taking the last of
   * the worn hat also takes it off.
   */
  remove(id: string, count: number): void {
    this.check("remove", id, count);
    const held = this.count(id);
    if (count > held) {
      throw new InventoryError(
        "not-enough",
        `remove ${count} "${id}": only ${held} held`,
      );
    }
    if (count === held) {
      this.counts.delete(id);
      if (this.wornHat === id) {
        this.wornHat = undefined;
      }
    } else {
      this.counts.set(id, held - count);
    }
  }

  /** How many of the item the player holds; 0 for an unknown item. */
  count(id: string): number {
    return this.counts.get(id) ?? 0;
  }

  /** Whether the player holds at least count of the item. */
  has(id: string, count: number): boolean {
    return this.count(id) >= count;
  }

  /** How many items with the ability the player holds, all kinds together. */
  countWith(ability: Ability): number {
    return this.catalog
      .withAbility(ability)
      .reduce((sum, item) => sum + this.count(item.id), 0);
  }

  /** Every held item, in catalog order. */
  items(): Stack[] {
    return this.catalog
      .items()
      .map((item) => ({ item, count: this.count(item.id) }))
      .filter(({ count }) => count > 0);
  }

  /** The held key items, in catalog order. */
  keyItems(): Stack[] {
    return this.items().filter(({ item }) => item.key);
  }

  /**
   * Adds the sticker to the sticker book. Returns whether it is new, so that
   * the caller can celebrate it once.
   */
  unlockSticker(id: string): boolean {
    if (this.hasSticker(id)) {
      return false;
    }
    this.unlockedStickers.add(id);
    return true;
  }

  hasSticker(id: string): boolean {
    return this.unlockedStickers.has(id);
  }

  /** The ids of the unlocked stickers, in the order they were unlocked. */
  stickers(): string[] {
    return [...this.unlockedStickers];
  }

  /**
   * Makes the critter the companion, in place of any earlier one. Whether the
   * critter is a friend is for the caller to decide.
   */
  setCompanion(id: string): void {
    this.chosenCompanion = id;
  }

  clearCompanion(): void {
    this.chosenCompanion = undefined;
  }

  /** The companion's id; undefined without one. */
  companion(): string | undefined {
    return this.chosenCompanion;
  }

  /**
   * Gives the player the weapon, which weapons then lists. A new one ends the
   * choice made with equip, so that the reward can be used at once; the Stick,
   * which is owned from the start, is no new one.
   */
  grantWeapon(id: string): void {
    if (this.ownedWeapons.has(id)) {
      return;
    }
    const isNew = !this.hasWeapon(id);
    this.ownedWeapons.add(id);
    if (isNew) {
      this.equippedWeapon = undefined;
    }
  }

  /** Whether the player owns the weapon; the Stick is owned from the start. */
  hasWeapon(id: string): boolean {
    return id === OWNED_FROM_START || this.ownedWeapons.has(id);
  }

  /**
   * The ids of the weapons that were granted, in the order they were first
   * granted. The Stick is among them only if it was granted.
   */
  weapons(): string[] {
    return [...this.ownedWeapons];
  }

  /**
   * Chooses the weapon to use, in place of any chosen before. Throws an
   * InventoryError ("not-owned"), and changes nothing, for a weapon the player
   * does not own.
   */
  equip(id: string): void {
    if (!this.hasWeapon(id)) {
      throw new InventoryError("not-owned", `equip "${id}": not owned`);
    }
    this.equippedWeapon = id;
  }

  /**
   * The weapon the player chose; undefined when none is chosen. weaponInUse
   * tells which one is used then.
   */
  chosenWeapon(): string | undefined {
    return this.equippedWeapon;
  }

  /**
   * Puts the hat on, in place of any worn before. Throws an InventoryError,
   * and changes nothing, for an item that is not a hat of the catalog
   * ("not-a-hat") and for a hat the player holds none of ("not-enough").
   */
  wear(id: string): void {
    if (!this.catalog.isHat(id)) {
      throw new InventoryError("not-a-hat", `wear "${id}": not a hat`);
    }
    if (!this.has(id, 1)) {
      throw new InventoryError("not-enough", `wear "${id}": none held`);
    }
    this.wornHat = id;
  }

  /** Takes the worn hat off; the player still holds it. */
  takeOffHat(): void {
    this.wornHat = undefined;
  }

  /** The worn hat's item id; undefined when none is worn. */
  hat(): string | undefined {
    return this.wornHat;
  }

  private check(action: "add" | "remove", id: string, count: number): void {
    if (!this.catalog.item(id)) {
      throw new InventoryError(
        "unknown-item",
        `${action} ${count} "${id}": unknown item`,
      );
    }
    if (!Number.isInteger(count) || count < 1) {
      throw new InventoryError(
        "invalid-count",
        `${action} ${count} "${id}": count must be a whole number of at least 1`,
      );
    }
  }
}
