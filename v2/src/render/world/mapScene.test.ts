import { readFileSync } from "node:fs";
import {
  Box3,
  type BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Frustum,
  HemisphereLight,
  InstancedMesh,
  Light,
  Matrix4,
  Mesh,
  type MeshLambertMaterial,
  type Object3D,
  PointLight,
  type Scene,
  Texture,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { describe, expect, it } from "vitest";
import { Vec } from "../../rules/geom/geom";
import type { LightSource } from "../../rules/world/lights";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { createCharacterModel } from "../models/characterModel";
import { describeCharacter } from "../models/roster";
import { DEFAULT_LOOK } from "./biomes";
import { createEffectLayer } from "./effects";
import { createMapScene, DRAW_CALL_BUDGET } from "./mapScene";

/**
 * A meadow of 6 by 4 cells with a tree in its top left corner. A dark one also
 * has a ledge, 1 unit high, over its bottom row. Bosses stand at the given places.
 */
function meadow(
  biome = "village",
  dark = false,
  bosses: readonly (readonly [x: number, y: number])[] = [],
): GameMap {
  const size = { width: 6, height: 4 };
  const ledge = {
    id: 2,
    type: "height_area",
    x: 0,
    y: 3 * 128,
    width: 6 * 128,
    height: 128,
    properties: [{ name: "height", type: "float", value: 1 }],
  };
  return parseMap({
    orientation: "orthogonal",
    ...size,
    tilewidth: 128,
    tileheight: 128,
    properties: [
      { name: "biome", value: biome },
      { name: "dark", value: dark },
    ],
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
      {
        name: "objects",
        type: "objectgroup",
        objects: [
          ...(dark ? [ledge] : []),
          ...bosses.map(([x, y], i) => ({
            id: 3 + i,
            type: "boss",
            x: x * 128,
            y: y * 128,
            point: true,
            properties: [{ name: "boss", value: "grumbling_grub" }],
          })),
        ],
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
  { name: "village", ground: "path", color: 0xe4a672 },
  { name: "glow_cave", ground: "path", color: 0x5a6988 },
  { name: "shell_grotto", ground: "path", color: 0xc28569 },
  { name: "tree_roots", ground: "path", color: 0xb86f50 },
  { name: "pebble_beach", ground: "sand", color: 0xe8b796 },
])("draws the $ground of the $name in the colour of its biome", (row) => {
  const { scene } = createMapScene(readShippedMap(row.name));

  const ground = scene.getObjectByName(row.ground) as Mesh<
    BufferGeometry,
    MeshLambertMaterial
  >;
  expect(ground.material.color).toEqual(new Color(row.color));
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

it.each([
  { name: "glow_cave" },
  { name: "bramble_thicket" },
  { name: "shell_grotto" },
  { name: "tree_roots" },
])(
  "draws the $name with the fox, its boss and three things that it threw within the draw call budget",
  async ({ name }) => {
    const map = readShippedMap(name);
    const { scene } = createMapScene(map);
    const [{ bossId, pos }, ...others] = map.bosses;
    expect(others).toEqual([]);
    const effects = await createEffectLayer(async () => new Texture(), map);
    scene.add(
      createCharacterModel(describeCharacter("playable", "fox")).object,
      createCharacterModel(describeCharacter("boss", bossId)).object,
      effects.object,
    );

    effects.update({
      particles: [],
      clouds: [],
      spores: [],
      bossHazards: [1, 2, 3].map((x) => ({
        bossId,
        middle: pos.add(new Vec(x, 0)),
      })),
      shots: [],
    });

    // Hidden meshes count too, as if every other effect showed as well.
    expect(all(scene, Mesh).length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  },
);

it("shows every pot on its cell until it is lifted, and again once it stands again", () => {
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

  expect(showPots(() => true)).toBe(true);

  expect(shown()).toEqual([
    [22.5, 0, 4.5],
    [25.5, 0, 6.5],
    [27.5, 0, 8.5],
  ]);
});

it("shows the carried and the thrown pot where they are, without a shadow that would stay behind", () => {
  const { scene, showPotsInAir } = createMapScene(
    readShippedMap("puzzle_test"),
  );
  const [mesh] = all<InstancedMesh>(scene, InstancedMesh).filter(
    ({ name }) => name === "pot_in_air",
  );
  expect(mesh.visible).toBe(false);

  showPotsInAir([
    { x: 20.5, y: 1.25, z: 4 },
    { x: 22, y: 0.5, z: 4 },
  ]);

  expect(mesh).toMatchObject({ visible: true, castShadow: false, count: 2 });
  const places = [0, 1].map((index) => {
    const matrix = new Matrix4();
    mesh.getMatrixAt(index, matrix);
    return new Vector3().setFromMatrixPosition(matrix).toArray();
  });
  expect(places).toEqual([
    [20.5, 1.25, 4],
    [22, 0.5, 4],
  ]);

  showPotsInAir([]);

  expect(mesh.visible).toBe(false);
});

it("wakes the Big Tree up while the village is on the screen, once The Sleepy Tree is done", () => {
  const { scene, setQuestProps } = createMapScene(readShippedMap("village"));
  // The sun's shadows reach the whole map, so its camera has every tree in view.
  const [{ shadow }] = all(scene, DirectionalLight);
  const { projectionMatrix, matrixWorldInverse } = shadow.camera;
  const view = new Frustum().setFromProjectionMatrix(
    projectionMatrix.clone().multiply(matrixWorldInverse),
  );
  // As three.js picks what it draws in a frame.
  const drawn = () =>
    all<InstancedMesh>(scene, InstancedMesh)
      .filter((mesh) => mesh.name.startsWith("big_tree"))
      .filter((mesh) => mesh.count > 0 && view.intersectsObject(mesh))
      .map(({ name, count }) => [name, count]);
  // The first frame, which three.js also measures the hidden model in.
  all(scene, InstancedMesh).forEach((mesh) => view.intersectsObject(mesh));
  expect(drawn()).toEqual([["big_tree", 1]]);

  setQuestProps((quest) => quest === "sleepy_tree");

  expect(drawn()).toEqual([["big_tree_awake", 1]]);
});

it.each([
  { place: "a lit map with two bosses", dark: false, ground: 0 },
  // On the ledge.
  { place: "a dark map with two bosses", dark: true, ground: 1 },
])("draws one ring of 6 tiles around each boss on $place", (row) => {
  const bosses = [
    [1.5, 2],
    [4, 3.5],
  ] as const;
  const { scene } = createMapScene(meadow("village", row.dark, bosses));

  const rings = all(scene, Mesh).filter(({ name }) => name === "arena_ring");

  expect(rings).toHaveLength(2);
  const near = (value: number) => expect.closeTo(value, 1) as number;
  const measured = rings.map((ring) => {
    const box = new Box3().setFromObject(ring, true);
    const { x, y, z } = box.getCenter(new Vector3());
    const { x: width, y: height, z: depth } = box.getSize(new Vector3());
    return { x, y, z, width, height, depth };
  });
  // The glow reaches 0.25 beyond the line on every side.
  const size = { width: near(12.5), height: near(0), depth: near(12.5) };
  expect(measured).toEqual([
    { x: near(1.5), y: near(0), z: near(2), ...size },
    { x: near(4), y: near(row.ground), z: near(3.5), ...size },
  ]);
});

it("draws no ring on a map without a boss", () => {
  const { scene } = createMapScene(meadow());

  expect(scene.getObjectByName("arena_ring")).toBeUndefined();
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
    sun: sun && { color: sun.color.clone(), intensity: sun.intensity },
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

it("turns the house dark within 0.4 seconds of a sleep, and light again after the next", () => {
  const { scene, fadeToTimeOfDay, updateFade } = createMapScene(
    readShippedMap("house"),
  );
  const day = readLook(scene);

  fadeToTimeOfDay("night");
  updateFade(0.4);

  const night = readLook(scene);
  // By day the sun has a strength of 1.9 and the soft light one of 1.7.
  expect(night.sun.intensity).toBeCloseTo(1.33, 9);
  expect(night.ambient.intensity).toBeCloseTo(1.36, 9);
  expect(lightness(night.sky)).toBeLessThan(lightness(day.sky));
  expect(lightness(night.fog.color)).toBeLessThan(lightness(day.fog.color));

  fadeToTimeOfDay("day");
  updateFade(0.4);

  expect(readLook(scene)).toEqual(day);
});

it("fades from day to night in 0.4 seconds, and back from the middle without a jump", () => {
  const { scene, setTimeOfDay, fadeToTimeOfDay, updateFade } =
    createMapScene(meadow());
  const day = readLook(scene);
  setTimeOfDay("night");
  const night = readLook(scene);
  setTimeOfDay("day");
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      updateFade(1 / 60);
    }
  };

  fadeToTimeOfDay("night");
  expect(readLook(scene)).toEqual(day);
  run(12);
  const halfway = readLook(scene);
  expect(halfway.sun.intensity).toBeCloseTo(1.7, 9);
  expect(halfway.ambient.intensity).toBeCloseTo(1.35, 9);
  for (const shade of [
    (look: typeof day) => look.sun.color,
    (look: typeof day) => look.ambient.skyColor,
    (look: typeof day) => look.ambient.groundColor,
    (look: typeof day) => look.fog.color,
    (look: typeof day) => look.sky,
  ]) {
    expect(lightness(shade(halfway))).toBeLessThan(lightness(shade(day)));
    expect(lightness(shade(halfway))).toBeGreaterThan(lightness(shade(night)));
  }

  fadeToTimeOfDay("day");
  run(1);
  expect(readLook(scene).sun.intensity).toBeCloseTo(1.7, 2);
  run(23);
  expect(readLook(scene)).toEqual(day);

  fadeToTimeOfDay("night");
  run(24);
  expect(readLook(scene)).toEqual(night);
});

it.each([{ place: "dark cave", name: "glow_cave" }])(
  "looks the same in the $place by day and by night",
  ({ name }) => {
    const { scene, setTimeOfDay } = createMapScene(readShippedMap(name));
    const day = readLook(scene);

    setTimeOfDay("night");

    expect(readLook(scene)).toEqual(day);
  },
);

describe("a dark map", () => {
  /** Lit things on the map, one more than there are lights for. */
  const sources: LightSource[] = [
    // The critter walks down against the ledge, so it is not on top of it.
    { pos: new Vec(2.5, 3), radius: 3.5, color: "lantern" },
    { pos: new Vec(4.5, 3.5), radius: 2.5, color: "red" },
    { pos: new Vec(1.5, 0.5), radius: 2.5, color: "blue" },
    { pos: new Vec(3.5, 0.5), radius: 2.5, color: "green" },
    { pos: new Vec(5.5, 0.5), radius: 2.5, color: "purple" },
  ];

  /** The point lights of a scene that are on, as plain values. */
  function shining(scene: Scene) {
    return all(scene, PointLight)
      .filter(({ intensity }) => intensity > 0)
      .map(({ position, distance, color }) => ({
        x: position.x,
        y: position.y,
        z: position.z,
        distance,
        color: color.getHex(),
      }));
  }

  it("has no sun and no shadows, only dim light in dark air, whatever its biome", () => {
    const { scene } = createMapScene(meadow("woods", true));

    expect(all(scene, DirectionalLight)).toEqual([]);
    const [dim, ...others] = all(scene, HemisphereLight);
    expect(others).toEqual([]);
    expect(dim.intensity).toBeGreaterThan(0);
    expect(dim.intensity).toBeLessThan(DEFAULT_LOOK.hemisphere.intensity);
    expect(scene.background).toEqual(new Color(0x181425));
    expect(scene.fog?.color).toEqual(new Color(0x181425));
    const casters: string[] = [];
    scene.traverse(({ castShadow, name }) => {
      if (castShadow) {
        casters.push(name);
      }
    });
    expect(casters).toEqual([]);
  });

  it("always has 4 point lights, however many things shine", () => {
    const { scene, setLights } = createMapScene(meadow("village", true));
    const pool = all(scene, PointLight);
    expect(pool).toHaveLength(4);
    expect(shining(scene)).toEqual([]);

    for (const { count, on } of [
      { count: 1, on: 1 },
      { count: 5, on: 4 },
      { count: 2, on: 2 },
      { count: 0, on: 0 },
    ]) {
      setLights(sources.slice(0, count));

      expect(shining(scene)).toHaveLength(on);
      expect(all(scene, PointLight)).toEqual(pool);
    }
  });

  it("is lit from above each source and a little towards the camera, over all of its radius and in its colour", () => {
    const { scene, setLights } = createMapScene(meadow("village", true));

    setLights(sources.slice(0, 2));

    // Each reaches the ground at its radius behind the source, where the ground is
    // farthest from the light: 4.5 or 3.5 units away over the floor and 3 below.
    const distance = (units: number) => expect.closeTo(units, 3) as number;
    expect(shining(scene)).toEqual([
      { x: 2.5, y: 3, z: 4, distance: distance(5.408), color: 0xead4aa },
      { x: 4.5, y: 4, z: 4.5, distance: distance(4.61), color: 0xe43b44 },
    ]);
  });

  it.each(["grumbling_grub", "cranky_crab"])(
    "has a warm light well above the %s, also when it swells to spit",
    (bossId) => {
      const { scene, setLights } = createMapScene(meadow("village", true));
      const boss = createCharacterModel(describeCharacter("boss", bossId));
      const { max } = new Box3().setFromObject(boss.object, true);

      setLights([{ pos: new Vec(2.5, 1.5), radius: 5, color: "boss" }]);

      const [{ y, color }] = shining(scene);
      expect(color).toBe(0xfeae34);
      // It swells by a tenth.
      expect(y - max.y * 1.1).toBeGreaterThan(0.5);
    },
  );

  it("has the critter's light well above the fox, also in the tallest hat", () => {
    const { scene, setLights } = createMapScene(meadow("village", true));
    const fox = createCharacterModel(describeCharacter("playable", "fox"));
    fox.setHat("glow_hat");
    const { max } = new Box3().setFromObject(fox.object, true);

    setLights([{ pos: new Vec(2.5, 1.5), radius: 3.5, color: "lantern" }]);

    const [{ y }] = shining(scene);
    // Closer than this, it burns out the hat and leaves the face dark.
    expect(y - max.y).toBeGreaterThan(0.5);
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
