import { WEAPONS, weaponInUse } from "../combat/weapons";
import type { Lang } from "../i18n/i18n";
import type { Catalog } from "../inventory/catalog";
import type { Inventory } from "../inventory/inventory";

/** One thing in the backpack, as its screen shows it. */
export interface BackpackTile {
  /** The id of the item or the weapon. */
  readonly id: string;
  /** What a tap can do: wear a hat, equip a weapon, or nothing for an item. */
  readonly kind: "item" | "hat" | "weapon";
  /** The name in the player's language. */
  readonly name: string;
  /** The icon name, such as "berry". */
  readonly icon: string;
  /** How many are held; 1 for a weapon. */
  readonly count: number;
  /** Whether it is the worn hat or the weapon in use. */
  readonly active: boolean;
}

const WEAPON_ICONS: Readonly<Record<(typeof WEAPONS)[number], string>> = {
  stick: "stick",
  sturdy_stick: "sturdy_stick",
  sparkle_wand: "wand",
};

/**
 * One tile per held item, in catalog order, then one per owned weapon, oldest
 * first. The Stick is always there. A weapon that the game does not know, such
 * as one from a newer save, has no name or picture and gets no tile. The items
 * are named in lang, and t gives the weapons' names.
 */
export function backpackTiles(
  inventory: Inventory,
  catalog: Catalog,
  lang: Lang,
  t: (key: string) => string,
): BackpackTile[] {
  const items = inventory.items().map(({ item, count }): BackpackTile => ({
    id: item.id,
    kind: catalog.isHat(item.id) ? "hat" : "item",
    name: item.name[lang],
    icon: item.icon,
    count,
    active: inventory.hat() === item.id,
  }));
  const inUse = weaponInUse(inventory.weapons(), inventory.chosenWeapon());
  const weapons = WEAPONS.filter((id) => inventory.hasWeapon(id)).map(
    (id): BackpackTile => ({
      id,
      kind: "weapon",
      name: t(`weapon.${id}`),
      icon: WEAPON_ICONS[id],
      count: 1,
      active: id === inUse,
    }),
  );
  return [...items, ...weapons];
}
