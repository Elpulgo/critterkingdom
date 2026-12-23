import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalog } from "./catalog";
import { Inventory } from "./inventory";
import { restoreInventory, snapshot } from "./state";

const catalog = parseCatalog([
  { id: "berry", name: { en: "Berry", sv: "Bär" }, icon: "berry" },
  { id: "cookie", name: { en: "Cookie", sv: "Kaka" }, icon: "cookie" },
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

describe("an inventory restored from its saved state", () => {
  it("holds the same things, also after a trip through JSON", () => {
    const inventory = new Inventory(catalog);
    inventory.add("grandmas_hat", 1);
    inventory.add("berry", 3);
    inventory.unlockSticker("hat_hero");
    inventory.unlockSticker("frog");
    inventory.setCompanion("firefly");
    inventory.grantWeapon("sturdy_stick");
    inventory.grantWeapon("sparkle_wand");
    inventory.wear("grandmas_hat");

    const saved = JSON.parse(JSON.stringify(snapshot(inventory)));
    expect(saved).toEqual({
      items: { berry: 3, grandmas_hat: 1 },
      stickers: ["hat_hero", "frog"],
      companion: "firefly",
      weapons: ["sturdy_stick", "sparkle_wand"],
      hat: "grandmas_hat",
    });

    const restored = restoreInventory(catalog, saved);
    expect(restored.count("berry")).toBe(3);
    expect(restored.count("grandmas_hat")).toBe(1);
    expect(restored.stickers()).toEqual(["hat_hero", "frog"]);
    expect(restored.companion()).toBe("firefly");
    expect(restored.weapons()).toEqual(["sturdy_stick", "sparkle_wand"]);
    expect(restored.hat()).toBe("grandmas_hat");
  });

  it("shares no state with the snapshot", () => {
    const inventory = new Inventory(catalog);
    inventory.add("berry", 2);
    inventory.unlockSticker("frog");
    inventory.grantWeapon("sturdy_stick");
    const state = snapshot(inventory);

    inventory.add("berry", 5);
    inventory.unlockSticker("hat_hero");
    inventory.grantWeapon("sparkle_wand");
    inventory.setCompanion("firefly");

    expect(state).toEqual({
      items: { berry: 2 },
      stickers: ["frog"],
      companion: "",
      weapons: ["sturdy_stick"],
    });

    const restored = restoreInventory(catalog, state);
    restored.add("berry", 1);
    restored.unlockSticker("owl");
    restored.grantWeapon("sparkle_wand");

    expect(state.items).toEqual({ berry: 2 });
    expect(state.stickers).toEqual(["frog"]);
    expect(state.weapons).toEqual(["sturdy_stick"]);
  });

  it("has no hat key in its saved state when no hat is worn", () => {
    expect(snapshot(new Inventory(catalog))).not.toHaveProperty("hat");
  });

  it.each(["stick", "sturdy_stick"])(
    "still has the %s chosen over a newer weapon",
    (chosen) => {
      const inventory = new Inventory(catalog);
      inventory.grantWeapon("sturdy_stick");
      inventory.grantWeapon("sparkle_wand");
      inventory.equip(chosen);

      const saved = JSON.parse(JSON.stringify(snapshot(inventory)));
      expect(saved).toMatchObject({
        weapons: ["sturdy_stick", "sparkle_wand"],
        weapon: chosen,
      });

      expect(restoreInventory(catalog, saved).chosenWeapon()).toBe(chosen);
    },
  );

  it("has no weapon chosen when its saved state has none", () => {
    const inventory = new Inventory(catalog);
    inventory.grantWeapon("sturdy_stick");
    const state = snapshot(inventory);
    expect(state).not.toHaveProperty("weapon");

    expect(restoreInventory(catalog, state).chosenWeapon()).toBeUndefined();
  });

  it("holds what a real v1 save held", () => {
    const shipped = parseCatalog(
      readJson("../../../../assets/data/items.json"),
    );
    const save = readJson("../save/testdata/v1/version2.json") as {
      progress: { session: { inventory: unknown } };
    };

    const restored = restoreInventory(shipped, save.progress.session.inventory);

    expect(restored.count("berry")).toBe(2);
    expect(restored.count("cookie")).toBe(1);
    expect(restored.hat()).toBe("grandmas_hat");
    expect(restored.stickers()).toEqual(["hat_hero"]);
    expect(restored.companion()).toBeUndefined();
    expect(restored.weapons()).toEqual([]);
  });

  it("drops zero counts and repeated sticker and weapon ids", () => {
    const restored = restoreInventory(catalog, {
      items: { berry: 0, cookie: 1 },
      stickers: ["frog", "hat_hero", "frog"],
      weapons: ["sturdy_stick", "sparkle_wand", "sturdy_stick"],
    });

    expect(snapshot(restored)).toEqual({
      items: { cookie: 1 },
      stickers: ["frog", "hat_hero"],
      companion: "",
      weapons: ["sturdy_stick", "sparkle_wand"],
    });
  });
});

describe("a saved inventory that the game cannot hold", () => {
  it.each([
    {
      name: "an unknown item",
      state: { items: { berry: 1, golden_acorn: 1 } },
      code: "unknown-item",
    },
    {
      name: "none of an unknown item",
      state: { items: { golden_acorn: 0 } },
      code: "unknown-item",
    },
    {
      name: "a negative count",
      state: { items: { berry: 1, cookie: -1 } },
      code: "invalid-count",
    },
    {
      name: "a worn hat that is not held",
      state: { items: { leaf_crown: 1 }, hat: "grandmas_hat" },
      code: "not-enough",
    },
    {
      name: "a worn item that is not a hat",
      state: { items: { berry: 1 }, hat: "berry" },
      code: "not-a-hat",
    },
    {
      name: "a worn hat that is not in the catalog",
      state: { items: { berry: 1 }, hat: "top_hat" },
      code: "not-a-hat",
    },
    {
      name: "a chosen weapon that is not owned",
      state: { weapons: ["sturdy_stick"], weapon: "sparkle_wand" },
      code: "not-owned",
    },
  ])("is refused with $name", ({ state, code }) => {
    expect(() => restoreInventory(catalog, state)).toThrow(
      expect.objectContaining({ name: "InventoryError", code }),
    );
  });

  it.each([
    {
      name: "a list of items",
      state: { items: ["berry"] },
      reason: 'field "items" is a list, want an object',
    },
    {
      name: "a count written as text",
      state: { items: { berry: "2" } },
      reason: 'field "items.berry" is a string, want a number',
    },
    {
      name: "stickers that are not a list",
      state: { stickers: "frog" },
      reason: 'field "stickers" is a string, want a list',
    },
    {
      name: "a companion that is not an id",
      state: { companion: 7 },
      reason: 'field "companion" is a number, want a string',
    },
    {
      name: "a weapon that is not an id",
      state: { weapons: [7] },
      reason: 'field "weapons[0]" is a number, want a string',
    },
    {
      name: "a worn hat that is not an id",
      state: { hat: true },
      reason: 'field "hat" is a boolean, want a string',
    },
    {
      name: "a chosen weapon that is not an id",
      state: { weapon: 7 },
      reason: 'field "weapon" is a number, want a string',
    },
  ])("is refused with $name", ({ state, reason }) => {
    expect(() => restoreInventory(catalog, state)).toThrow(reason);
  });
});

/** Reads a JSON file by its path from this test's folder. */
function readJson(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
}
