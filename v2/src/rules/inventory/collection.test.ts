import { describe, expect, it } from "vitest";
import { parseCatalog } from "./catalog";
import { Inventory } from "./inventory";

// Stickers, companions and weapons are not in the item catalog, so an empty
// one will do.
const catalog = parseCatalog([]);

describe("Inventory's collections", () => {
  it("keeps weapons in the order they were won, and owns one granted twice once", () => {
    const inventory = new Inventory(catalog);
    expect(inventory.weapons()).toEqual([]);

    inventory.grantWeapon("stick");
    inventory.grantWeapon("sturdy_stick");
    inventory.grantWeapon("stick");

    expect(inventory.weapons()).toEqual(["stick", "sturdy_stick"]);
    expect(inventory.hasWeapon("stick")).toBe(true);
    expect(inventory.hasWeapon("sparkle_wand")).toBe(false);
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
