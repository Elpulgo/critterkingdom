import type { AssetLoader } from "../assets/loader";
import { type Catalog, parseCatalog } from "../rules/inventory/catalog";

/**
 * Loads every item the game knows. Rejects, in production too, when the file
 * cannot be loaded or is broken.
 */
export async function loadItemCatalog(
  loader: AssetLoader<unknown, unknown>,
): Promise<Catalog> {
  return parseCatalog(await loader.loadJson("data/items.json"));
}
