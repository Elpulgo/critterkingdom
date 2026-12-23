import type { AssetLoader } from "../assets/loader";
import { parseSpecies, type Species } from "../rules/critter/species";

/**
 * Loads every species of critter in the game, in the order of the file.
 * Rejects, in production too, when the file cannot be loaded or is broken.
 */
export async function loadSpecies(
  loader: AssetLoader<unknown, unknown>,
): Promise<Species[]> {
  return parseSpecies(await loader.loadJson("critters.json"));
}
