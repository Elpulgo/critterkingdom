import { describe, expect, it } from "vitest";
import { parseCatalog } from "../inventory/catalog";
import { Inventory } from "../inventory/inventory";
import { backpackTiles } from "./backpack";

const catalog = parseCatalog([
  { id: "berry", name: { en: "Berry", sv: "Bär" }, icon: "berry" },
  { id: "cookie", name: { en: "Cookie", sv: "Kaka" }, icon: "cookie" },
  {
    id: "grandmas_hat",
    name: { en: "Grandma's Hat", sv: "Mormors hatt" },
    icon: "hat",
    hat: true,
  },
  {
    id: "leaf_crown",
    name: { en: "Leaf Crown", sv: "Lövkrona" },
    icon: "leaf_crown",
    hat: true,
  },
]);

/** Gives the key itself, so a tile shows which text it asked for. */
const keys = (key: string) => key;

const stick = {
  id: "stick",
  kind: "weapon",
  name: "weapon.stick",
  icon: "stick",
  count: 1,
  active: true,
};

describe("backpackTiles", () => {
  it.each([
    { lang: "en", berry: "Berry", hat: "Grandma's Hat", crown: "Leaf Crown" },
    { lang: "sv", berry: "Bär", hat: "Mormors hatt", crown: "Lövkrona" },
  ] as const)(
    "lists only what is held, in catalog order, named in $lang, with the worn hat marked",
    ({ lang, berry, hat, crown }) => {
      const inventory = new Inventory(catalog);
      inventory.add("leaf_crown", 1);
      inventory.add("grandmas_hat", 1);
      inventory.add("berry", 3);
      inventory.wear("leaf_crown");

      expect(backpackTiles(inventory, catalog, lang, keys)).toEqual([
        {
          id: "berry",
          kind: "item",
          name: berry,
          icon: "berry",
          count: 3,
          active: false,
        },
        {
          id: "grandmas_hat",
          kind: "hat",
          name: hat,
          icon: "hat",
          count: 1,
          active: false,
        },
        {
          id: "leaf_crown",
          kind: "hat",
          name: crown,
          icon: "leaf_crown",
          count: 1,
          active: true,
        },
        stick,
      ]);
    },
  );

  it("shows the Stick, in use, to a critter that has won no weapon", () => {
    const inventory = new Inventory(catalog);

    expect(backpackTiles(inventory, catalog, "en", keys)).toEqual([stick]);
  });

  it("lists won weapons after the Stick by age, and marks only the one in use", () => {
    const inventory = new Inventory(catalog);
    inventory.grantWeapon("sparkle_wand");
    inventory.grantWeapon("sturdy_stick");
    const weapons = () =>
      backpackTiles(inventory, catalog, "en", keys).map(
        ({ name, icon, active }) => ({ name, icon, active }),
      );

    expect(weapons()).toEqual([
      { name: "weapon.stick", icon: "stick", active: false },
      { name: "weapon.sturdy_stick", icon: "sturdy_stick", active: false },
      { name: "weapon.sparkle_wand", icon: "wand", active: true },
    ]);

    inventory.equip("stick");

    expect(weapons().map(({ active }) => active)).toEqual([true, false, false]);
  });
});
