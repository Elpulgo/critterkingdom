import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Material, type Object3D, SkinnedMesh, Texture } from "three";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { parseEnemies } from "../rules/combat/enemies";
import type { EnemyState } from "./actors";
import { loadItemCatalog } from "./itemCatalog";
import { loadStage } from "./stage";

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
  fallbacks: { image: new Texture(), audio: new ArrayBuffer() },
  strict: true,
});

const itemCatalog = await loadItemCatalog(loader);

const definitions = parseEnemies(await loader.loadJson("data/enemies.json"));

const FOX = { name: "Pip", species: "fox", colour: "orange" };

const loadMeadow = () =>
  loadStage(loader, "meadow", FOX, itemCatalog, [], definitions);

/** The meshes of the enemies that show. */
function shownEnemies(root: Object3D): SkinnedMesh[] {
  const shown: SkinnedMesh[] = [];
  root.traverseVisible((each) => {
    if (each instanceof SkinnedMesh) {
      shown.push(each);
    }
  });
  return shown;
}

it("shows the enemy of each marker while it is there, hides it once it has run off, and shows it again", async () => {
  const { scene, map, models, enemies } = await loadMeadow();
  models.forEach(({ object }) => (object.visible = false));
  const states = map.enemies.map(({ objectId, enemyId, pos }): EnemyState => ({
    objectId,
    enemyId,
    position: { x: pos.x, y: 0, z: pos.y },
    facing: "down",
    walking: false,
    phase: "idle",
    defeated: false,
    flash: 0,
  }));
  /** The enemies that show, with where each stands. */
  const drawn = () =>
    shownEnemies(scene).map(({ name, parent }) => ({
      name,
      at: parent?.position.toArray(),
    }));
  const everybody = states.map(({ enemyId, position: { x, y, z } }) => ({
    name: enemyId,
    at: [x, y, z],
  }));
  expect(drawn()).toEqual([]);

  enemies.update(states, 0, 0);
  expect(drawn()).toEqual(everybody);

  enemies.update(states.slice(1), 0, 0);
  expect(drawn()).toEqual(everybody.slice(1));

  enemies.update(states, 0, 0);
  expect(drawn()).toEqual(everybody);
});

it("draws the wind-up and the hit of an enemy on its model", async () => {
  const { map, enemies } = await loadMeadow();
  const { objectId, pos } = map.enemies.find(
    ({ enemyId }) => enemyId === "sulky_slime",
  )!;
  enemies.update(
    [
      {
        objectId,
        enemyId: "sulky_slime",
        position: { x: pos.x, y: 0, z: pos.y },
        facing: "down",
        walking: false,
        phase: "telegraph",
        defeated: false,
        flash: 1,
      },
    ],
    0,
    0,
  );

  const [slime] = shownEnemies(enemies.object);
  expect(slime.scale.toArray()).toEqual([1.15, 0.75, 1.15]);
  const { emissive } = slime.material as Material & {
    emissive: { getHex(): number };
  };
  expect(emissive.getHex()).toBe(0xffffff);
});

it("frees what every enemy holds on the GPU when the map is left", async () => {
  const { map, enemies, dispose } = await loadMeadow();
  enemies.object.traverse((each) => (each.visible = true));
  const held = shownEnemies(enemies.object).flatMap(
    ({ geometry, material, skeleton }) => [
      geometry,
      material as Material,
      // The places of the bones, which three.js makes when it first draws a model.
      skeleton.computeBoneTexture().boneTexture!,
    ],
  );
  expect(held).toHaveLength(3 * map.enemies.length);
  const freed = new Set<unknown>();
  held.forEach((each) =>
    // All of them have this event, which the union of their types hides.
    (each as Material).addEventListener("dispose", () => freed.add(each)),
  );

  dispose();

  expect(freed).toEqual(new Set(held));
});
