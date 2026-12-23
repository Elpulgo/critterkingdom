/**
 * The weapon that every critter has; the inventory lists it only if it was
 * granted.
 */
export const OWNED_FROM_START = "stick";

/** The weapons of the game, oldest first. */
export const WEAPONS = [
  OWNED_FROM_START,
  "sturdy_stick",
  "sparkle_wand",
] as const;

/**
 * The weapon that the critter uses: the chosen one if it is owned, otherwise
 * the newest owned in the order of WEAPONS, whatever order they were won in.
 * The Stick counts as owned, listed or not. A weapon that is not in WEAPONS,
 * such as one from a newer save, is used only when it is chosen.
 */
export function weaponInUse(
  owned: readonly string[],
  chosen: string | undefined,
): string {
  const owns = (id: string) => id === OWNED_FROM_START || owned.includes(id);
  if (chosen !== undefined && owns(chosen)) {
    return chosen;
  }
  return WEAPONS.findLast(owns) ?? OWNED_FROM_START;
}
