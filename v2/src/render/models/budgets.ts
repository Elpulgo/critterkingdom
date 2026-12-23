/**
 * The most triangles the 3D model of each kind of character may have, with its
 * ground shadow, and those of a hat. docs/ART-BIBLE.md has the same numbers: change both together.
 */

/** A playable critter or a villager. */
export const PLAYABLE_CRITTER_TRIANGLE_BUDGET = 1500;

/** A wild critter or an enemy. */
export const SMALL_CHARACTER_TRIANGLE_BUDGET = 800;

export const BOSS_TRIANGLE_BUDGET = 2500;

/** A hat, on top of what its wearer has. */
export const HAT_TRIANGLE_BUDGET = 150;
