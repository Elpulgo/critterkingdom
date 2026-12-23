import { describe, expect, it } from "vitest";
import { parseCatalog } from "./catalog";
import { Inventory } from "./inventory";

const catalog = parseCatalog([
  { id: "berry", name: { en: "Berry", sv: "Bär" }, icon: "berry" },
  {
    id: "grandmas_hat",
    name: { en: "Grandma's Hat", sv: "Mormors hatt" },
    icon: "hat",
    key: true,
    hat: true,
  },
  {
    id: "leaf_crown",
    name: { en: "Leaf Crown", sv: "Lövkrona" },
    icon: "leaf_crown",
    hat: true,
  },
]);

/** Holds a berry and a Leaf Crown, and wears the crown. */
function crownedInventory(): Inventory {
  const inventory = new Inventory(catalog);
  inventory.add("berry", 1);
  inventory.add("leaf_crown", 1);
  inventory.wear("leaf_crown");
  return inventory;
}

describe("Inventory's worn hat", () => {
  it("is replaced by another held hat", () => {
    const inventory = crownedInventory();
    inventory.add("grandmas_hat", 1);

    inventory.wear("grandmas_hat");

    expect(inventory.hat()).toBe("grandmas_hat");
  });

  it.each([
    { name: "a held item that is not a hat", id: "berry", code: "not-a-hat" },
    { name: "an item not in the catalog", id: "top_hat", code: "not-a-hat" },
    { name: "a hat not held", id: "grandmas_hat", code: "not-enough" },
  ])("stays on when $name is refused", ({ id, code }) => {
    const inventory = crownedInventory();

    expect(() => inventory.wear(id)).toThrow(
      expect.objectContaining({ name: "InventoryError", code }),
    );
    expect(inventory.hat()).toBe("leaf_crown");
  });

  it("stays held when it is taken off", () => {
    const inventory = crownedInventory();

    inventory.takeOffHat();

    expect(inventory.hat()).toBeUndefined();
    expect(inventory.count("leaf_crown")).toBe(1);
  });

  it("comes off when the last one is given away", () => {
    const inventory = crownedInventory();
    inventory.add("leaf_crown", 1);

    inventory.remove("leaf_crown", 1);
    expect(inventory.hat()).toBe("leaf_crown");

    inventory.remove("leaf_crown", 1);
    expect(inventory.hat()).toBeUndefined();
  });
});
