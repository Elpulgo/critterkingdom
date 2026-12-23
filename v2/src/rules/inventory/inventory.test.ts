import { describe, expect, it } from "vitest";
import { parseCatalog } from "./catalog";
import { Inventory, InventoryError } from "./inventory";
import type { InventoryErrorCode, Stack } from "./inventory";

const catalog = parseCatalog([
  { id: "berry", name: { en: "Berry", sv: "Bär" }, icon: "berry" },
  { id: "cookie", name: { en: "Cookie", sv: "Kaka" }, icon: "cookie" },
  {
    id: "grandmas_hat",
    name: { en: "Grandma's Hat", sv: "Mormors hatt" },
    icon: "hat",
    key: true,
  },
  {
    id: "old_key",
    name: { en: "Old Key", sv: "Gammal nyckel" },
    icon: "key",
    key: true,
  },
]);

/** Renders stacks as "id×count", so that they compare against literals. */
function held(stacks: readonly Stack[]): string[] {
  return stacks.map(({ item, count }) => `${item.id}×${count}`);
}

/** The code of the InventoryError that action throws; undefined without one. */
function refusal(action: () => void): InventoryErrorCode | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof InventoryError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe("Inventory", () => {
  it("refuses to deliver more than the player holds, and takes nothing", () => {
    const inventory = new Inventory(catalog);
    inventory.add("berry", 2);

    expect(refusal(() => inventory.remove("berry", 3))).toBe("not-enough");
    expect(inventory.count("berry")).toBe(2);
  });

  it("adds up collected items, and a delivery takes exactly what was delivered", () => {
    const inventory = new Inventory(catalog);
    inventory.add("cookie", 1);
    inventory.add("berry", 1);
    inventory.add("berry", 2);

    inventory.remove("berry", 2);
    expect(inventory.count("berry")).toBe(1);
    expect(inventory.has("berry", 1)).toBe(true);
    expect(inventory.has("berry", 2)).toBe(false);
    expect(held(inventory.items())).toEqual(["berry×1", "cookie×1"]);

    inventory.remove("cookie", 1);
    expect(held(inventory.items())).toEqual(["berry×1"]);
  });

  it.each<{
    name: string;
    action: (inventory: Inventory) => void;
    want: InventoryErrorCode;
  }>([
    {
      name: "adding an unknown item",
      action: (inventory) => inventory.add("nope", 1),
      want: "unknown-item",
    },
    {
      name: "removing an unknown item",
      action: (inventory) => inventory.remove("nope", 1),
      want: "unknown-item",
    },
    {
      name: "adding zero",
      action: (inventory) => inventory.add("berry", 0),
      want: "invalid-count",
    },
    {
      name: "adding a negative count",
      action: (inventory) => inventory.add("berry", -1),
      want: "invalid-count",
    },
    {
      name: "adding half an item",
      action: (inventory) => inventory.add("berry", 1.5),
      want: "invalid-count",
    },
    {
      name: "removing zero",
      action: (inventory) => inventory.remove("berry", 0),
      want: "invalid-count",
    },
    {
      name: "removing a negative count",
      action: (inventory) => inventory.remove("berry", -1),
      want: "invalid-count",
    },
  ])("refuses $name, and changes nothing", ({ action, want }) => {
    const inventory = new Inventory(catalog);
    inventory.add("berry", 2);

    expect(refusal(() => action(inventory))).toBe(want);
    expect(held(inventory.items())).toEqual(["berry×2"]);
  });

  it("lists key items apart, in catalog order, only while they are held", () => {
    const inventory = new Inventory(catalog);
    inventory.add("berry", 1);
    expect(held(inventory.keyItems())).toEqual([]);

    inventory.add("old_key", 1);
    inventory.add("grandmas_hat", 2);
    expect(held(inventory.keyItems())).toEqual(["grandmas_hat×2", "old_key×1"]);

    inventory.remove("grandmas_hat", 2);
    expect(held(inventory.keyItems())).toEqual(["old_key×1"]);
  });
});
