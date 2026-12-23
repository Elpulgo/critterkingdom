import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Mesh, Texture } from "three";
import { expect, it } from "vitest";
import { loadItemCatalog } from "../../src/app/itemCatalog.ts";
import { loadStage } from "../../src/app/stage.ts";
import { createAssetLoader } from "../../src/assets/loader.ts";
import { DRAW_CALL_BUDGET } from "../../src/render/world/mapScene.ts";
import { parsePotDrops } from "../../src/rules/combat/drops.ts";
import { parseEnemies } from "../../src/rules/combat/enemies.ts";
import { buildManifest, collectAssets } from "../assets/assetList.ts";

const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");

const loader = createAssetLoader<Texture, unknown>({
  manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
    hashed: false,
  }),
  baseUrl: `${repoFolder}/`,
  // Stands in for the network: the unhashed URLs are paths in the repository.
  fetch: async (file) => new Response(await readFile(file)),
  // Stand in for the browser's image and audio decoding.
  decodeImage: async () => new Texture(),
  decodeAudio: async (content) => content,
  fallbacks: { image: new Texture(), audio: undefined },
  strict: true,
});

/** The names of the meshes of the pieces. One mesh draws all the pots of a map. */
const PIECES = new Set([
  "push_block",
  "flower_switch",
  "mushroom",
  "painting",
  "step_tile",
  "pot",
  "door",
]);

it.each([
  { name: "glow_cave", pieces: 4 },
  { name: "puzzle_test", pieces: 15 },
  { name: "tree_roots", pieces: 5 },
  { name: "shell_grotto", pieces: 4 },
])(
  "draws $name with its characters and all its puzzle pieces within the draw call budget",
  async ({ name, pieces }) => {
    const { scene } = await loadStage(
      loader,
      name,
      { name: "Pip", species: "fox", colour: "orange" },
      await loadItemCatalog(loader),
      parsePotDrops(await loader.loadJson("data/pots.json")),
      parseEnemies(await loader.loadJson("data/enemies.json")),
    );

    const meshes: Mesh[] = [];
    scene.traverse((object) => {
      if (object instanceof Mesh) {
        meshes.push(object);
      }
    });

    // Each mesh has one material, so three.js draws it in one call.
    expect(meshes.length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
    expect(meshes.filter((mesh) => PIECES.has(mesh.name))).toHaveLength(pieces);
  },
);
