import type { AssetLoader } from "../assets/loader";
import { type Atlas, type AtlasMap, createAtlas } from "../rules/guide/guide";
import { parseMap } from "../rules/world/tilemap";

const MAP_FOLDER = "maps";

/**
 * Loads the file of every map of the game, without its music and its models, for
 * the guide arrow to find the way between them. Never rejects: a map that cannot
 * be loaded or is broken only gives a warning, and the arrow leads neither to it
 * nor through it.
 */
export async function loadAtlas(
  loader: AssetLoader<unknown, unknown>,
): Promise<Atlas> {
  const maps = await Promise.all(
    loader.list(MAP_FOLDER).map((path) => loadAtlasMap(loader, path)),
  );
  return createAtlas(maps.filter((map) => map !== undefined));
}

async function loadAtlasMap(
  loader: AssetLoader<unknown, unknown>,
  path: string,
): Promise<AtlasMap | undefined> {
  try {
    const { npcs, items, warps } = parseMap(await loader.loadJson(path));
    const name = path.slice(`${MAP_FOLDER}/`.length, -".tmj".length);
    return { name, npcs, items, warps };
  } catch (error) {
    console.warn(`the guide arrow does not know ${path}:`, error);
    return undefined;
  }
}
