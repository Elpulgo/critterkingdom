import type { Vec } from "../geom/geom";

/** How far from the critter's feet a boss's can be to be framed, in tiles. */
const ARENA_RANGE = 9;
/** Which part of the way from the critter to the boss the camera looks at. */
const ARENA_SHARE = 0.4;
/** How far from the critter the camera looks at most, in tiles. */
const ARENA_MAX_SHIFT = 3;

/**
 * The point on the floor plan that the camera looks at, so that the critter and
 * the boss that fights it are in one picture. Both are given by their feet. It is
 * the critter's own place without a fighting boss, and with one that is too far
 * away.
 */
export function arenaFocus(playerPos: Vec, boss: Vec | undefined): Vec {
  const toBoss = boss?.sub(playerPos);
  if (!toBoss || toBoss.len() > ARENA_RANGE) {
    return playerPos;
  }
  return playerPos.add(toBoss.scale(ARENA_SHARE).clampLen(ARENA_MAX_SHIFT));
}

/** The first of the bosses that still fights, so is neither hungry nor a friend. */
export function fightingBoss<
  Boss extends { readonly hungry: boolean; readonly friend: boolean },
>(bosses: readonly Boss[]): Boss | undefined {
  return bosses.find(({ hungry, friend }) => !hungry && !friend);
}
