import type { AssetLoader, ProgressCallback } from "../assets/loader";
import type { MapJson } from "../rules/mapNeeds";

/** What the test page shows once everything has loaded. */
export interface LoaderDemoSummary {
  /** The size of the village map in tiles. */
  mapWidth: number;
  mapHeight: number;
  /** How many items data/items.json lists. */
  itemCount: number;
  /** The file names of the frog's part images. */
  frogTextures: string[];
}

/**
 * Loads one asset of each kind the game has: the village map with its music
 * and villagers, the item list and the frog's part sheet. Rejects with the
 * loader's error when one of them cannot be loaded. The maps next to the
 * village still preload when this resolves.
 */
export async function runLoaderDemo<TImage, TAudio>(
  loader: AssetLoader<TImage, TAudio>,
  onProgress: ProgressCallback,
): Promise<LoaderDemoSummary> {
  // Each load reports its own progress; the overall progress is their average.
  const fractions = [0, 0, 0];
  const progressOf = (index: number) => (fraction: number) => {
    fractions[index] = fraction;
    onProgress(fractions.reduce((sum, f) => sum + f, 0) / fractions.length);
  };

  const [{ map }, [items], frog] = await Promise.all([
    loader.loadMap("village", progressOf(0)),
    loader.loadAll(["data/items.json"], progressOf(1)),
    loader.loadPartSheet("critters/frog", progressOf(2)),
  ]);

  const { width, height } = map as MapJson & { width: number; height: number };
  return {
    mapWidth: width,
    mapHeight: height,
    itemCount: (items as unknown[]).length,
    frogTextures: Object.keys(frog.textures),
  };
}
