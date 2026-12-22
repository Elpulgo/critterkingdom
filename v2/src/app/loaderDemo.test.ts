import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { runLoaderDemo } from "./loaderDemo";

const repoFolder = fileURLToPath(new URL("../../..", import.meta.url));

it("loads the village, the items and the frog from the game's own assets", async () => {
  const loader = createAssetLoader({
    manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
      hashed: false,
    }),
    baseUrl: repoFolder,
    // Stands in for the network: the unhashed URLs are paths in the repository.
    fetch: async (file) => new Response(await readFile(file)),
    // Stand in for the browser's image and audio decoding.
    decodeImage: async (content) => content,
    decodeAudio: async (content) => content,
    fallbacks: { image: new Blob(), audio: new ArrayBuffer() },
    strict: true,
  });
  const progress: number[] = [];

  const summary = await runLoaderDemo(loader, (fraction) => {
    progress.push(fraction);
  });

  expect(summary).toEqual({
    mapWidth: 40,
    mapHeight: 30,
    itemCount: 13,
    frogTextures: [
      "down_legs.png",
      "down_body.png",
      "down_eyes.png",
      "side_body.png",
      "side_legs.png",
      "side_eyes.png",
      "up_legs.png",
      "up_body.png",
      "up_eyes.png",
    ],
  });
  expect(progress).toEqual([...progress].sort((a, b) => a - b));
  expect(progress.indexOf(1)).toBe(progress.length - 1);

  // The demo leaves the maps next to the village loading; wait for them here.
  await (
    await loader.loadMap("village")
  ).preloaded;
});
