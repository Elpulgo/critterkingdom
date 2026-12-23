import type { Ability, Catalog, Item } from "./catalog";

/** Why the inventory refused a change. */
export type InventoryErrorCode =
  "unknown-item" | "invalid-count" | "not-enough";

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

/** What the player carries. */
export class Inventory {
  private readonly catalog: Catalog;
  /** How many are held, by item id; an item not held has no entry. */
  private readonly counts = new Map<string, number>();

  /** An empty inventory for the items in the catalog. */
  constructor(catalog: Catalog) {
    this.catalog = catalog;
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
   * when the player holds fewer than count ("not-enough").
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
