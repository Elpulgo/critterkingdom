import type { Species, TimeOfDay } from "./species";

/**
 * The outside state that decides which critters can appear. The caller builds
 * it each time it asks.
 */
export interface CritterWorld {
  readonly timeOfDay: TimeOfDay;
  /** The quest flags that are set; none when left out. */
  readonly flags?: ReadonlySet<string>;
  /** The species id of the critter following the player, if one is. */
  readonly companion?: string | undefined;
  /** The species id of today's daily visitor, if there is one. */
  readonly visitor?: string | undefined;
}

/**
 * Whether the species can appear in the world: every condition it states must
 * hold. A species with an empty activeAt is about at any time.
 */
export function active(species: Species, world: CritterWorld): boolean {
  const { id, activeAt, needsFlag, needsCompanion, dailyVisitor } = species;
  return (
    (activeAt.length === 0 || activeAt.includes(world.timeOfDay)) &&
    (!needsFlag || (world.flags?.has(needsFlag) ?? false)) &&
    (!needsCompanion || world.companion === needsCompanion) &&
    (!dailyVisitor || world.visitor === id)
  );
}
