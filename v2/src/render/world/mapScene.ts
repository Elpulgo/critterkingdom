import {
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import type { TimeOfDay } from "../../rules/critter/species";
import { Vec } from "../../rules/geom/geom";
import type { LightSource } from "../../rules/world/lights";
import { onGround, toWorld, type WorldPoint } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { disposeObject3D } from "../dispose";
import { PALETTE, type PaletteColor } from "../palette";
import {
  fadeLook,
  type GroundColors,
  type MapLook,
  mapLook,
  nightLook,
} from "./biomes";
import { createLightPool } from "./lightPool";
import { buildPropMeshes, showPlacements } from "./propModels";
import {
  placePots,
  placeProps,
  placeSunflowers,
  type QuestDone,
} from "./propPlacement";
import { buildTerrain, type GroundMaterial, type TerrainMesh } from "./terrain";

/** The most draw calls a frame may take, from the budget in v2/README.md. */
export const DRAW_CALL_BUDGET = 100;

/** The colour of each ground material on a map whose look sets no other. */
const GROUND_COLORS: Readonly<Record<GroundMaterial, PaletteColor>> = {
  grass: PALETTE.meadowGreen,
  path: PALETTE.lightTan,
  sand: PALETTE.peach,
  floor: PALETTE.lightTan,
  water: PALETTE.pondBlue,
  wall: PALETTE.coolGrey,
  cliff: PALETTE.warmTaupe,
};

/** The way to the sun: high up, at the top left of the map. */
const TO_SUN = new Vector3(-1, 2, -0.8).normalize();

/** The width and height of the shadow map, in pixels. */
const SHADOW_MAP_SIZE = 2048;

/** Keeps a face from casting specks of shadow on itself, in world units. */
const SHADOW_NORMAL_BIAS = 0.03;

/**
 * How far the ring around a boss is from where the boss starts, in world units:
 * as near as the critter must come for the boss to notice it.
 */
const ARENA_RADIUS = 6;

/** How far the glow of the ring reaches to each side of its line. */
const ARENA_GLOW = 0.25;

/** Keeps the ring from flickering through the ground, in world units. */
const ARENA_LIFT = 0.03;

export interface MapScene {
  readonly scene: Scene;
  /** What the props that have no model are called, each name once. */
  readonly unknown: readonly string[];
  /**
   * Shows the map by day or by night, from the next frame on. Only dark
   * maps always look the same.
   */
  setTimeOfDay(time: TimeOfDay): void;
  /**
   * Changes the map to how it is by day or by night, as setTimeOfDay does, but
   * softly, over 0.4 seconds of updateFade. A fade that is still under way goes
   * on from how the map looks now, without a jump.
   */
  fadeToTimeOfDay(time: TimeOfDay): void;
  /** Moves the fade on by dtSeconds. Does nothing when none is under way. */
  updateFade(dtSeconds: number): void;
  /**
   * Lets exactly these light sources shine on a dark map, at most MAX_LIGHTS of
   * them. Does nothing on a map that is not dark.
   */
  setLights(sources: readonly LightSource[]): void;
  /**
   * Shows exactly the pots for whose object id stands is true. Returns whether a
   * pot went away or came back, in which case the shadows must be drawn again.
   */
  showPots(stands: (objectId: number) => boolean): boolean;
  /**
   * Shows a pot with its bottom at each of these places, and no others apart from
   * those of showPots: the carried one and the thrown one, so at most two. They cast
   * no shadow.
   */
  showPotsInAir(places: readonly WorldPoint[]): void;
  /**
   * Shows every quest_prop as it is once its quest is done, if done says so of
   * that quest, and otherwise as it is before. The shadows must be drawn again
   * after it.
   */
  setQuestProps(done: QuestDone): void;
  /** Frees what the scene holds on the GPU. Call it when leaving the map. */
  dispose(): void;
}

/**
 * Builds the 3D world of a map, in the look of its biome by day, with every pot
 * standing, no quest done, a sunflower at each checkpoint and a ring on the floor
 * around each boss's marker. A dark map has no sun and no shadows, but lights that
 * setLights turns on.
 */
export function createMapScene(map: GameMap): MapScene {
  const dayLook = mapLook(map);
  const { placements, unknown } = placeProps(map);
  const props = buildPropMeshes([
    ...placements.filter(({ quest }) => !quest),
    ...placeSunflowers(map),
  ]);
  const questProps = (done: QuestDone) =>
    placeProps(map, done).placements.filter(({ quest }) => quest);
  // With room for both models of each, and both in place until the sun is set
  // up, so that its shadows reach the larger one too.
  const questMeshes = buildPropMeshes([
    ...questProps(() => false),
    ...questProps(() => true),
  ]);
  const pots = placePots(map);
  // One mesh, or none on a map without pots.
  const potMeshes = buildPropMeshes(pots);
  let shownPots = pots;
  // One mesh with room for two, however few pots the map has.
  const airPots = buildPropMeshes(
    pots.slice(0, 1).flatMap((pot) => [pot, pot]),
  );
  for (const mesh of airPots) {
    mesh.name = "pot_in_air";
    // The shadows are drawn once and kept, and would stay behind.
    mesh.castShadow = false;
    mesh.visible = false;
  }
  const instanced = [...props, ...questMeshes, ...potMeshes];

  const scene = new Scene();
  for (const [material, mesh] of buildTerrain(map)) {
    scene.add(buildGroundMesh(material, mesh, dayLook.ground));
  }
  instanced.forEach((mesh) => scene.add(mesh));

  const hemisphere = new HemisphereLight();
  scene.add(hemisphere);
  const sun = dayLook.sun && new DirectionalLight();
  if (sun) {
    shineOn(sun, map, scene);
    // The target is in the scene too, because three.js reads its place there.
    scene.add(sun, sun.target);
  } else {
    instanced.forEach((mesh) => (mesh.castShadow = false));
  }
  const pool = map.dark ? createLightPool(map) : undefined;
  if (pool) {
    scene.add(...pool.lights);
  }
  // After the sun, whose shadows need not reach a ring that goes beyond the map.
  map.bosses.forEach(({ pos }) => scene.add(buildArenaRing(map, pos)));
  airPots.forEach((mesh) => scene.add(mesh));

  const sky = new Color();
  // Kept, because three.js checks every material again when the fog is another.
  const fog = new Fog(sky);
  scene.background = sky;
  scene.fog = fog;
  let shownLook: MapLook<number> = dayLook;
  function show(look: MapLook<number>) {
    shownLook = look;
    sky.set(look.sky);
    fog.color.set(look.fog.color);
    fog.near = look.fog.near;
    fog.far = look.fog.far;
    if (sun && look.sun) {
      sun.color.set(look.sun.color);
      sun.intensity = look.sun.intensity;
    }
    hemisphere.color.set(look.hemisphere.skyColor);
    hemisphere.groundColor.set(look.hemisphere.groundColor);
    hemisphere.intensity = look.hemisphere.intensity;
  }
  function setQuestProps(done: QuestDone) {
    const shown = questProps(done);
    questMeshes.forEach((mesh) =>
      showPlacements(
        mesh,
        shown.filter(({ model }) => model === mesh.name),
      ),
    );
  }
  setQuestProps(() => false);

  const lookAt = (time: TimeOfDay) =>
    time === "night" && !map.dark ? nightLook(dayLook) : dayLook;
  let fade: { from: MapLook<number>; to: MapLook; seconds: number } | undefined;
  show(dayLook);

  return {
    scene,
    unknown,
    setTimeOfDay(time) {
      fade = undefined;
      show(lookAt(time));
    },
    fadeToTimeOfDay(time) {
      fade = { from: shownLook, to: lookAt(time), seconds: 0 };
    },
    updateFade(dtSeconds) {
      if (!fade) {
        return;
      }
      fade.seconds += dtSeconds;
      const { from, to, seconds } = fade;
      show(fadeLook(from, to, seconds));
      if (shownLook === to) {
        fade = undefined;
      }
    },
    setLights(sources) {
      pool?.set(sources);
    },
    showPots(stands) {
      const standing = pots.filter(({ objectId }) => stands(objectId));
      if (
        standing.length === shownPots.length &&
        standing.every((pot, i) => pot === shownPots[i])
      ) {
        return false;
      }
      potMeshes.forEach((mesh) => showPlacements(mesh, standing));
      shownPots = standing;
      return true;
    },
    showPotsInAir(places) {
      for (const mesh of airPots) {
        showPlacements(
          mesh,
          places.map((position) => ({ ...pots[0], position })),
        );
        mesh.visible = places.length > 0;
      }
    },
    setQuestProps,
    dispose() {
      disposeObject3D(scene);
      // The places of the instances are the mesh's own, not its geometry's.
      [...instanced, ...airPots].forEach((mesh) => mesh.dispose());
      sun?.shadow.dispose();
    },
  };
}

function buildGroundMesh(
  material: GroundMaterial,
  { positions, normals, indices }: TerrainMesh,
  colors: GroundColors = {},
): Mesh {
  const geometry = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("normal", new Float32BufferAttribute(normals, 3))
    .setIndex([...indices]);
  const mesh = new Mesh(
    geometry,
    new MeshLambertMaterial({
      color: colors[material] ?? GROUND_COLORS[material],
    }),
  );
  mesh.name = material;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * A glowing ring that lies flat on the floor around a place. It is unlit, so it
 * shows on a dark map too.
 */
function buildArenaRing(map: GameMap, middle: Vec): Mesh {
  // Two bands, so that there is a circle of corners on the line itself.
  const geometry = new RingGeometry(
    ARENA_RADIUS - ARENA_GLOW,
    ARENA_RADIUS + ARENA_GLOW,
    96,
    2,
  );
  const { position } = geometry.attributes;
  const colors = new Float32BufferAttribute(
    new Float32Array(position.count * 4).fill(1),
    4,
  );
  for (let i = 0; i < position.count; i++) {
    // Strongest on the line, and gone at both edges.
    const off = Math.hypot(position.getX(i), position.getY(i)) - ARENA_RADIUS;
    colors.setW(i, 1 - Math.abs(off) / ARENA_GLOW);
  }
  geometry.setAttribute("color", colors);
  geometry.rotateX(-Math.PI / 2);

  const ring = new Mesh(
    geometry,
    new MeshBasicMaterial({
      color: PALETTE.sunnyYellow,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  ring.name = "arena_ring";
  const { x, y, z } = onGround(map, middle);
  ring.position.set(x, y + ARENA_LIFT, z);
  // Under every other picture, such as an item that lies on the line.
  ring.renderOrder = -1;
  return ring;
}

/**
 * Aims the sun at the middle of the map, and fits its shadows to the map's
 * whole rectangle and to everything that stands in the world.
 */
function shineOn(sun: DirectionalLight, map: GameMap, world: Object3D): void {
  const corner = toWorld(new Vec(map.cols, map.rows));
  const middle = toWorld(new Vec(map.cols / 2, map.rows / 2));
  const bounds = new Box3()
    .setFromObject(world)
    .expandByPoint(new Vector3(0, 0, 0))
    .expandByPoint(new Vector3(corner.x, corner.y, corner.z));

  sun.target.position.set(middle.x, middle.y, middle.z);
  // At this distance all of the world is in front of the sun.
  const distance = bounds.getSize(new Vector3()).length();
  sun.position.copy(sun.target.position).addScaledVector(TO_SUN, distance);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();

  const { shadow } = sun;
  sun.castShadow = true;
  shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  shadow.normalBias = SHADOW_NORMAL_BIAS;
  // Turns the shadow camera the way the sun shines, to measure the world in it.
  shadow.updateMatrices(sun);
  const { camera } = shadow;
  const seen = bounds.applyMatrix4(camera.matrixWorldInverse);
  camera.left = seen.min.x;
  camera.right = seen.max.x;
  camera.bottom = seen.min.y;
  camera.top = seen.max.y;
  // The camera looks along its negative z axis.
  camera.near = -seen.max.z;
  camera.far = -seen.min.z;
  camera.updateProjectionMatrix();
}
