import { readFileSync } from "node:fs";
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Light,
  Mesh,
  type Object3D,
  Texture,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { describe, expect, it } from "vitest";
import { staticCharacter } from "../../rules/anim/character";
import { parseLayout } from "../../rules/anim/layout";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { buildAtlas } from "../sprites/atlas";
import { createCharacterSprite } from "../sprites/characterSprite";
import { createMapScene, DRAW_CALL_BUDGET } from "./mapScene";

/** A meadow of 6 by 4 cells with a tree in its top left corner. */
function meadow(biome = "village"): GameMap {
  const size = { width: 6, height: 4 };
  return parseMap({
    orientation: "orthogonal",
    ...size,
    tilewidth: 128,
    tileheight: 128,
    properties: [{ name: "biome", value: biome }],
    tilesets: [
      {
        firstgid: 1,
        name: "t",
        tilecount: 1,
        tiles: [{ id: 0, type: "grass" }],
      },
    ],
    layers: [
      { name: "ground", type: "tilelayer", ...size, data: Array(24).fill(1) },
      {
        name: "props",
        type: "objectgroup",
        objects: [{ id: 1, type: "tree", x: 0, y: 0, width: 128, height: 128 }],
      },
    ],
  });
}

function readShippedMap(name: string): GameMap {
  const file = new URL(`../../../../assets/maps/${name}.tmj`, import.meta.url);
  return parseMap(JSON.parse(readFileSync(file, "utf8")));
}

/** A character with the shipped part sheet of a folder under sprites/. */
function readShippedCharacter(folder: string): Object3D {
  const id = folder.slice(folder.lastIndexOf("/") + 1);
  const file = new URL(
    `../../../../assets/sprites/${folder}/${id}.json`,
    import.meta.url,
  );
  const layout = parseLayout(JSON.parse(readFileSync(file, "utf8")));
  const parts = [...layout.views.values()].flatMap((view) => view.parts);
  // What the images show does not matter for how often three.js draws.
  const blank = { pixels: new Uint8ClampedArray(4), width: 1, height: 1 };
  const atlas = buildAtlas(
    layout,
    new Map(parts.map(({ image }) => [image, blank])),
  );
  const character = staticCharacter(folder, layout);
  return createCharacterSprite(character, new Texture(), atlas).object;
}

/** Everything of one class in a scene. */
function all<T extends Object3D>(
  root: Object3D,
  kind: abstract new (...args: never[]) => T,
): T[] {
  const found: T[] = [];
  root.traverse((object) => {
    if (object instanceof kind) {
      found.push(object);
    }
  });
  return found;
}

it.each([
  { biome: "village", color: 0xc0cbdc },
  { biome: "woods", color: 0x265c42 },
  { biome: "moon", color: 0xc0cbdc },
])("gives a map of the biome $biome its own fog and sky", (row) => {
  const { scene } = createMapScene(meadow(row.biome));

  expect(scene.background).toEqual(new Color(row.color));
  expect(scene.fog).toBeInstanceOf(Fog);
  expect(scene.fog?.color).toEqual(new Color(row.color));
});

it.each([
  { name: "village", props: 217 },
  { name: "woods", props: 246 },
])("draws all of the $name within the draw call budget", ({ name, props }) => {
  const { scene } = createMapScene(readShippedMap(name));

  // Each mesh has one material, so three.js draws it in one call.
  expect(all(scene, Mesh).length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  const drawn = all(scene, InstancedMesh).map(({ count }) => count);
  expect(drawn.reduce((sum, count) => sum + count)).toBe(props);
});

it.each([
  { name: "village", characters: 5 },
  { name: "woods", characters: 1 },
])(
  "draws the $name with the fox and its villagers within the draw call budget",
  ({ name, characters }) => {
    const map = readShippedMap(name);
    const { scene } = createMapScene(map);
    const folders = ["critters/fox", ...map.npcs.map(({ id }) => `npcs/${id}`)];
    expect(folders).toHaveLength(characters);

    folders.forEach((folder) => scene.add(readShippedCharacter(folder)));

    expect(all(scene, Mesh).length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  },
);

describe("the light of a map", () => {
  it("is one sun from the top left that casts shadows on the ground, and one hemisphere light", () => {
    const { scene } = createMapScene(meadow());

    expect(all(scene, Light)).toHaveLength(2);
    expect(all(scene, HemisphereLight)).toHaveLength(1);
    const [sun] = all(scene, DirectionalLight);
    expect(sun.castShadow).toBe(true);
    expect(sun.target.position.toArray()).toEqual([3, 0, 2]);
    expect(sun.position.x).toBeLessThan(3);
    expect(sun.position.y).toBeGreaterThan(0);
    expect(sun.position.z).toBeLessThan(2);
    const ground = scene.getObjectByName("grass");
    expect(ground?.receiveShadow).toBe(true);
  });

  it.each([
    { place: "top left corner", point: [0, 0, 0] },
    { place: "top right corner", point: [6, 0, 0] },
    { place: "bottom left corner", point: [0, 0, 4] },
    { place: "bottom right corner", point: [6, 0, 4] },
    { place: "top of the tree in the corner", point: [0.5, 2.1, 0.5] },
  ])("casts shadows as far as the $place", ({ point }) => {
    const { scene } = createMapScene(meadow());
    const [{ shadow }] = all(scene, DirectionalLight);

    // From -1 to 1 on every axis is what the shadow map holds.
    const seen = new Vector3(...point).project(shadow.camera);

    expect(Math.max(...seen.toArray().map(Math.abs))).toBeLessThanOrEqual(1);
  });
});

it("frees the shadow map and the places of the props when the map is left", () => {
  const { scene, dispose } = createMapScene(meadow());
  const [{ shadow }] = all(scene, DirectionalLight);
  // The renderer makes the shadow map when it first draws the scene.
  const drawnShadows = new WebGLRenderTarget(1, 1);
  shadow.map = drawnShadows;
  const [trees] = all<InstancedMesh>(scene, InstancedMesh);
  const freed: string[] = [];
  drawnShadows.addEventListener("dispose", () => freed.push("shadow map"));
  trees.addEventListener("dispose", () => freed.push("places"));
  trees.geometry.addEventListener("dispose", () => freed.push("geometry"));

  dispose();

  expect(freed.sort()).toEqual(["geometry", "places", "shadow map"]);
});
