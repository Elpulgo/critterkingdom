import {
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Scene,
  Vector3,
} from "three";
import type { TimeOfDay } from "../../rules/critter/species";
import { Vec } from "../../rules/geom/geom";
import type { LightSource } from "../../rules/world/lights";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { disposeObject3D } from "../dispose";
import { PALETTE, type PaletteColor } from "../palette";
import { type MapLook, mapLook, nightLook } from "./biomes";
import { createLightPool } from "./lightPool";
import { buildPropMeshes, showPlacements } from "./propModels";
import { placePots, placeProps } from "./propPlacement";
import { buildTerrain, type GroundMaterial, type TerrainMesh } from "./terrain";

/** The most draw calls a frame may take, from the budget in v2/README.md. */
export const DRAW_CALL_BUDGET = 100;

const GROUND_COLORS: Readonly<Record<GroundMaterial, PaletteColor>> = {
  grass: PALETTE.meadowGreen,
  path: PALETTE.lightTan,
  water: PALETTE.pondBlue,
  cliff: PALETTE.warmTaupe,
};

/** The way to the sun: high up, at the top left of the map. */
const TO_SUN = new Vector3(-1, 2, -0.8).normalize();

/** The width and height of the shadow map, in pixels. */
const SHADOW_MAP_SIZE = 2048;

/** Keeps a face from casting specks of shadow on itself, in world units. */
const SHADOW_NORMAL_BIAS = 0.03;

export interface MapScene {
  readonly scene: Scene;
  /** What the props that have no model are called, each name once. */
  readonly unknown: readonly string[];
  /**
   * Shows the map by day or by night, from the next frame on. The house and
   * dark maps always look the same, because no sky shines in there.
   */
  setTimeOfDay(time: TimeOfDay): void;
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
  /** Frees what the scene holds on the GPU. Call it when leaving the map. */
  dispose(): void;
}

/**
 * Builds the 3D world of a map, in the light and the air of its biome by day, with
 * every pot standing. A dark map has no sun and no shadows, but lights that
 * setLights turns on.
 */
export function createMapScene(map: GameMap): MapScene {
  const dayLook = mapLook(map);
  const { placements, unknown } = placeProps(map);
  const props = buildPropMeshes(placements);
  const pots = placePots(map);
  // One mesh, or none on a map without pots.
  const potMeshes = buildPropMeshes(pots);
  let shownPots = pots;
  const instanced = [...props, ...potMeshes];

  const scene = new Scene();
  for (const [material, mesh] of buildTerrain(map)) {
    scene.add(buildGroundMesh(material, mesh));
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

  function show(look: MapLook) {
    scene.background = new Color(look.sky);
    scene.fog = new Fog(look.fog.color, look.fog.near, look.fog.far);
    if (sun && look.sun) {
      sun.color.set(look.sun.color);
      sun.intensity = look.sun.intensity;
    }
    hemisphere.color.set(look.hemisphere.skyColor);
    hemisphere.groundColor.set(look.hemisphere.groundColor);
    hemisphere.intensity = look.hemisphere.intensity;
  }
  const underTheSky = map.biome !== "house" && !map.dark;
  show(dayLook);

  return {
    scene,
    unknown,
    setTimeOfDay(time) {
      show(time === "night" && underTheSky ? nightLook(dayLook) : dayLook);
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
    dispose() {
      disposeObject3D(scene);
      // The places of the instances are the mesh's own, not its geometry's.
      instanced.forEach((mesh) => mesh.dispose());
      sun?.shadow.dispose();
    },
  };
}

function buildGroundMesh(
  material: GroundMaterial,
  { positions, normals, indices }: TerrainMesh,
): Mesh {
  const geometry = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("normal", new Float32BufferAttribute(normals, 3))
    .setIndex([...indices]);
  const mesh = new Mesh(
    geometry,
    new MeshLambertMaterial({ color: GROUND_COLORS[material] }),
  );
  mesh.name = material;
  mesh.receiveShadow = true;
  return mesh;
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
