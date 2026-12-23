import { describe, expect, it } from "vitest";
import { weaponInUse } from "../combat/weapons";
import { parseCatalog } from "./catalog";
import { Inventory } from "./inventory";

// Stickers, companions and weapons are not in the item catalog, so an empty
// one will do.
const catalog = parseCatalog([]);

describe("Inventory's collections", () => {
  it("keeps weapons in the order they were won, and owns one granted twice once", () => {
    const inventory = new Inventory(catalog);
    expect(inventory.weapons()).toEqual([]);

    inventory.grantWeapon("sparkle_wand");
    expect(inventory.hasWeapon("sparkle_wand")).toBe(true);
    expect(inventory.hasWeapon("sturdy_stick")).toBe(false);

    inventory.grantWeapon("sturdy_stick");
    inventory.grantWeapon("sparkle_wand");

    expect(inventory.weapons()).toEqual(["sparkle_wand", "sturdy_stick"]);
  });

  it("owns the Stick from the start, without listing it among the weapons won", () => {
    const inventory = new Inventory(catalog);
    expect(inventory.hasWeapon("stick")).toBe(true);

    inventory.grantWeapon("stick");

    expect(inventory.weapons()).toEqual([]);
  });

  it("tells a sticker is new only the first time it is unlocked", () => {
    const inventory = new Inventory(catalog);
    expect(inventory.hasSticker("hat_hero")).toBe(false);

    expect(inventory.unlockSticker("hat_hero")).toBe(true);
    expect(inventory.unlockSticker("frog")).toBe(true);
    expect(inventory.unlockSticker("hat_hero")).toBe(false);

    expect(inventory.hasSticker("hat_hero")).toBe(true);
    expect(inventory.stickers()).toEqual(["hat_hero", "frog"]);
  });

  it("replaces the companion when a new one is chosen", () => {
    const inventory = new Inventory(catalog);
    expect(inventory.companion()).toBeUndefined();

    inventory.setCompanion("firefly");
    expect(inventory.companion()).toBe("firefly");

    inventory.setCompanion("frog");
    expect(inventory.companion()).toBe("frog");

    inventory.clearCompanion();
    expect(inventory.companion()).toBeUndefined();
  });
});

describe("Inventory's chosen weapon", () => {
  const inUse = (inventory: Inventory) =>
    weaponInUse(inventory.weapons(), inventory.chosenWeapon());

  it("can be the Stick again after a newer weapon was won", () => {
    const inventory = new Inventory(catalog);
    inventory.grantWeapon("sturdy_stick");
    expect(inUse(inventory)).toBe("sturdy_stick");

    inventory.equip("stick");

    expect(inUse(inventory)).toBe("stick");
  });

  it("stays when a weapon that is not owned is refused", () => {
    const inventory = new Inventory(catalog);
    inventory.grantWeapon("sturdy_stick");
    inventory.equip("stick");

    expect(() => inventory.equip("sparkle_wand")).toThrow(
      expect.objectContaining({ name: "InventoryError", code: "not-owned" }),
    );
    expect(inventory.chosenWeapon()).toBe("stick");
  });

  it("gives way to a newly won weapon, but not to one already owned", () => {
    const inventory = new Inventory(catalog);
    inventory.grantWeapon("sturdy_stick");
    inventory.equip("stick");

    inventory.grantWeapon("sturdy_stick");
    expect(inUse(inventory)).toBe("stick");

    inventory.grantWeapon("sparkle_wand");
    expect(inUse(inventory)).toBe("sparkle_wand");
  });
});
