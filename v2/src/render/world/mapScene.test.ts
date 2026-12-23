import { readFileSync } from "node:fs";
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Light,
  Matrix4,
  Mesh,
  type Object3D,
  type Scene,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { describe, expect, it } from "vitest";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { createCharacterModel } from "../models/characterModel";
import { describeCharacter } from "../models/roster";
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
    const descriptions = [
      describeCharacter("playable", "fox"),
      ...map.npcs.map(({ id }) => describeCharacter("villager", id)),
    ];
    expect(descriptions).toHaveLength(characters);

    descriptions.forEach((description) =>
      scene.add(createCharacterModel(description).object),
    );

    expect(all(scene, Mesh).length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  },
);

it("shows every pot on its cell until it is lifted", () => {
  // Pots 15, 16 and 17 stand on the cells (22, 4), (25, 6) and (27, 8).
  const { scene, showPots } = createMapScene(readShippedMap("puzzle_test"));
  const shown = () =>
    all<InstancedMesh>(scene, InstancedMesh)
      .filter(({ name }) => name === "pot")
      .flatMap((mesh) =>
        Array.from({ length: mesh.count }, (_, index) => {
          const matrix = new Matrix4();
          mesh.getMatrixAt(index, matrix);
          return new Vector3().setFromMatrixPosition(matrix).toArray();
        }),
      );
  expect(shown()).toEqual([
    [22.5, 0, 4.5],
    [25.5, 0, 6.5],
    [27.5, 0, 8.5],
  ]);
  expect(showPots(() => true)).toBe(false);

  expect(showPots((objectId) => objectId !== 16)).toBe(true);

  expect(shown()).toEqual([
    [22.5, 0, 4.5],
    [27.5, 0, 8.5],
  ]);
});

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

/** How bright a map is, and in which colours. */
function readLook(scene: Scene) {
  const [sun] = all(scene, DirectionalLight);
  const [ambient] = all(scene, HemisphereLight);
  const { fog, background: sky } = scene;
  if (!(fog instanceof Fog) || !(sky instanceof Color)) {
    throw new Error("the scene has no fog or no sky");
  }
  return {
    sun: { color: sun.color.clone(), intensity: sun.intensity },
    ambient: {
      skyColor: ambient.color.clone(),
      groundColor: ambient.groundColor.clone(),
      intensity: ambient.intensity,
    },
    fog: { color: fog.color.clone(), near: fog.near, far: fog.far },
    sky: sky.clone(),
  };
}

function lightness(color: Color): number {
  return color.getHSL({ h: 0, s: 0, l: 0 }).l;
}

it.each(["village", "woods"])(
  "is darker in the %s at night, and looks as before when day comes",
  (biome) => {
    const { scene, setTimeOfDay } = createMapScene(meadow(biome));
    const day = readLook(scene);

    setTimeOfDay("night");

    const night = readLook(scene);
    expect(night.sun.intensity).toBeLessThan(day.sun.intensity);
    expect(night.ambient.intensity).toBeLessThan(day.ambient.intensity);
    expect(lightness(night.sky)).toBeLessThan(lightness(day.sky));
    expect(lightness(night.fog.color)).toBeLessThan(lightness(day.fog.color));

    setTimeOfDay("day");

    expect(readLook(scene)).toEqual(day);
  },
);

it.each([
  { place: "house", name: "house" },
  { place: "dark cave", name: "glow_cave" },
])("looks the same in the $place by day and by night", ({ name }) => {
  const { scene, setTimeOfDay } = createMapScene(readShippedMap(name));
  const day = readLook(scene);

  setTimeOfDay("night");

  expect(readLook(scene)).toEqual(day);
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
