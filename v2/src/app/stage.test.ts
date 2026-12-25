import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Box3,
  type BufferGeometry,
  type Material,
  Mesh,
  type MeshLambertMaterial,
  type Object3D,
  SkinnedMesh,
  Texture,
} from "three";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { describeCharacter } from "../render/models/roster";
import { parseEnemies } from "../rules/combat/enemies";
import { BOSS_KINDS } from "../rules/entity/boss";
import { parseMap } from "../rules/world/tilemap";
import type { DrawnBoss, EnemyState } from "./actors";
import { loadItemCatalog } from "./itemCatalog";
import { loadStage } from "./stage";

const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");

/** A loader of the real assets, which gets the content of each file from read. */
const createLoader = (read: (file: string) => Promise<BodyInit>) =>
  createAssetLoader<Texture, unknown>({
    manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
      hashed: false,
    }),
    baseUrl: `${repoFolder}/`,
    // Stands in for the network: the unhashed URLs are paths in the repository.
    fetch: async (file) => new Response(await read(file)),
    // Stand in for the browser's image and audio decoding.
    decodeImage: async () => new Texture(),
    decodeAudio: async (content) => content,
    fallbacks: { image: new Texture(), audio: new ArrayBuffer() },
    strict: true,
  });

const loader = createLoader(
  async (file) => new Uint8Array(await readFile(file)),
);

const itemCatalog = await loadItemCatalog(loader);

const definitions = parseEnemies(await loader.loadJson("data/enemies.json"));

const FOX = { name: "Pip", species: "fox", colour: "orange" };

const loadMeadow = () =>
  loadStage(loader, "meadow", FOX, itemCatalog, [], definitions);

/** The meshes of the characters that show. */
function shownCharacters(root: Object3D): SkinnedMesh[] {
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
    asleep: false,
    flash: 0,
  }));
  /** The enemies that show, with where each stands. */
  const drawn = () =>
    shownCharacters(scene).map(({ name, parent }) => ({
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
        asleep: false,
        flash: 1,
      },
    ],
    0,
    0,
  );

  const [slime] = shownCharacters(enemies.object);
  expect(slime.scale.toArray()).toEqual([1.15, 0.75, 1.15]);
  const { emissive } = slime.material as Material & {
    emissive: { getHex(): number };
  };
  expect(emissive.getHex()).toBe(0xffffff);
});

it("frees what every enemy holds on the GPU when the map is left", async () => {
  const { map, enemies, dispose } = await loadMeadow();
  enemies.object.traverse((each) => (each.visible = true));
  const held = shownCharacters(enemies.object).flatMap(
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

const loadRoom = (name: string, from = loader) =>
  loadStage(from, name, FOX, itemCatalog, [], definitions);

/** A room with one boss, and that boss as it stands at its marker. */
async function loadBossRoom(name: string) {
  const stage = await loadRoom(name);
  const [{ objectId, bossId, pos }] = stage.map.bosses;
  const idle: DrawnBoss = {
    objectId,
    bossId,
    position: { x: pos.x, y: 0, z: pos.y },
    stage: "idle",
    hungry: false,
    friend: false,
  };
  return { ...stage, idle };
}

const BOSS_ROOMS = [
  { room: "grubroom", boss: "grumbling_grub", vulnerable: "sulk" },
  { room: "bristleconeroom", boss: "bristlecone", vulnerable: "dizzy" },
  { room: "crabroom", boss: "cranky_crab", vulnerable: "tired" },
  { room: "queenroom", boss: "queen_grumblebee", vulnerable: "rest" },
];

/** The flat pictures that show below an object, with the box of all their quads. */
function shownPictures(root: Object3D) {
  const pictures: { image: Texture | null; quads: number; box: Box3 }[] = [];
  root.traverseVisible((each) => {
    if (each instanceof Mesh && !(each instanceof SkinnedMesh)) {
      const { geometry, material } = each as Mesh<
        BufferGeometry,
        MeshLambertMaterial
      >;
      pictures.push({
        image: material.map,
        // Each quad is two triangles.
        quads: geometry.drawRange.count / 6,
        box: new Box3().setFromObject(each),
      });
    }
  });
  return pictures;
}

it.each(BOSS_ROOMS)(
  "shows $boss of $room where it is, and hides it without a state",
  async ({ room, boss }) => {
    const { bosses, idle } = await loadBossRoom(room);
    const drawn = () =>
      shownCharacters(bosses.object).map(({ name, parent }) => ({
        name,
        at: parent?.position.toArray(),
      }));
    expect(drawn()).toEqual([]);

    bosses.update([{ ...idle, position: { x: 3, y: 0.5, z: 4 } }], 0, 0);
    expect(drawn()).toEqual([{ name: boss, at: [3, 0.5, 4] }]);

    bosses.update([], 0, 0);
    expect(drawn()).toEqual([]);
  },
);

it.each(BOSS_ROOMS)(
  "shows sweat and sleep above $boss only while it can be hit",
  async ({ room, vulnerable }) => {
    const { bosses, idle } = await loadBossRoom(room);
    const at = { ...idle, position: { x: 0, y: 0, z: 0 } };
    bosses.update([at], 0, 0);
    expect(shownPictures(bosses.object)).toEqual([]);

    bosses.update([{ ...at, stage: vulnerable }], 0, 0);

    bosses.object.updateMatrixWorld(true);
    const [body] = shownCharacters(bosses.object);
    const top = new Box3().setFromObject(body, true).max.y;
    const [sweat, sleep, ...others] = shownPictures(bosses.object);
    expect(others).toEqual([]);
    expect(sweat.image).toBe(
      await loader.loadImage("sprites/emotes/sweat.png"),
    );
    expect(sleep.image).toBe(await loader.loadImage("sprites/emotes/zzz.png"));
    for (const { quads, box } of [sweat, sleep]) {
      expect(quads).toBe(1);
      // Just above its squashed body.
      expect(box.min.y).toBeGreaterThan(top);
      expect(box.min.y).toBeLessThan(top + 0.1);
    }
    // Side by side, the sweat on the viewer's left.
    expect(sweat.box.max.x).toBeLessThan(sleep.box.min.x);

    bosses.update([at], 0, 0);
    expect(shownPictures(bosses.object)).toEqual([]);
  },
);

it("shows a ring of six flowers around a befriended boss, and none around a hungry one", async () => {
  const { bosses, idle } = await loadBossRoom("grubroom");
  bosses.update([{ ...idle, hungry: true }], 0, 0);
  expect(shownPictures(bosses.object)).toEqual([]);

  bosses.update([{ ...idle, friend: true }], 0, 0);

  const [flowers, ...others] = shownPictures(bosses.object);
  expect(others).toEqual([]);
  expect(flowers.image).toBe(
    await loader.loadImage("sprites/effects/flower_burst.png"),
  );
  expect(flowers.quads).toBe(6);
});

it("shows a Zzz above an enemy only while it sleeps", async () => {
  const { map, enemies } = await loadMeadow();
  const { objectId, enemyId, pos } = map.enemies[0];
  const awake: EnemyState = {
    objectId,
    enemyId,
    position: { x: pos.x, y: 0, z: pos.y },
    facing: "down",
    walking: false,
    phase: "idle",
    defeated: false,
    asleep: false,
    flash: 0,
  };
  enemies.update([awake], 0, 0);
  expect(shownPictures(enemies.object)).toEqual([]);

  enemies.update([{ ...awake, asleep: true }], 0, 0);

  const zzz = await loader.loadImage("sprites/emotes/zzz.png");
  expect(shownPictures(enemies.object).map(({ image }) => image)).toEqual([
    zzz,
  ]);

  enemies.update([awake], 0, 0);
  expect(shownPictures(enemies.object)).toEqual([]);
});

it("rejects a map with a boss that has no model, naming the boss", async () => {
  const unknownBoss = createLoader(async (file) => {
    const content = await readFile(file);
    return file.endsWith("grubroom.tmj")
      ? content.toString().replaceAll("grumbling_grub", "paper_tiger")
      : new Uint8Array(content);
  });

  await expect(loadRoom("grubroom", unknownBoss)).rejects.toThrow(
    "paper_tiger",
  );
});

it("frees what a boss and its pictures hold on the GPU when the map is left", async () => {
  const { bosses, dispose } = await loadBossRoom("grubroom");
  const held: unknown[] = [];
  bosses.object.traverse((each) => {
    if (each instanceof Mesh) {
      held.push(each.geometry, each.material);
    }
    if (each instanceof SkinnedMesh) {
      held.push(each.skeleton.computeBoneTexture().boneTexture);
    }
  });
  // The body, the sweat, the sleep and the flowers, and the places of the bones.
  expect(held).toHaveLength(9);
  const freed = new Set<unknown>();
  held.forEach((each) =>
    (each as Material).addEventListener("dispose", () => freed.add(each)),
  );

  dispose();

  expect(freed).toEqual(new Set(held));
});

it("has rules and a model for the boss of every map with one", async () => {
  const markers: string[] = [];
  for (const path of loader.list("maps")) {
    for (const { bossId } of parseMap(await loader.loadJson(path)).bosses) {
      markers.push(`${path}: ${bossId}`);
      expect(BOSS_KINDS.has(bossId), bossId).toBe(true);
      expect(() => describeCharacter("boss", bossId)).not.toThrow();
    }
  }

  expect(markers).toHaveLength(8);
});
