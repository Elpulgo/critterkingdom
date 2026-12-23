import type { PerspectiveCamera, Scene } from "three";
import { Vec } from "../../rules/geom/geom";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import {
  type CharacterModel,
  createCharacterModel,
} from "../models/characterModel";
import { describePlayer } from "../models/roster";
import { createMapScene } from "../world/mapScene";
import { createTitleCamera } from "./titleCamera";

/** The 3D picture behind the title. */
export interface TitleScene {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Fits the picture to a canvas of this size. */
  resize(width: number, height: number): void;
  /**
   * Shows the critter of this species in this coat, instead of the one shown
   * before. There is none until the first call. A species without a model shows
   * as the critter it is played as.
   */
  setPreview(species: string, coatId: string): void;
  /** Moves the camera along its path, and the critter in its breathing. */
  update(dtSeconds: number): void;
  /**
   * Frees what the map and the critter hold on the GPU. Call it when the title
   * closes, after the last time it is drawn.
   */
  dispose(): void;
}

/**
 * Builds the picture behind the title: the map without anybody on it, seen by a
 * camera that drifts slowly round the map's default spawn, where the critter of
 * the title stands. The rigs are the parsed data/rigs/<species>.json by species; a
 * critter without one holds still.
 */
export function createTitleScene(
  map: GameMap,
  rigs: ReadonlyMap<string, unknown>,
): TitleScene {
  const mapScene = createMapScene(map);
  const { scene } = mapScene;
  const spot = toWorld(
    map.defaultSpawn() ?? new Vec(map.cols, map.rows).scale(0.5),
  );
  const { camera, resize, placeAt } = createTitleCamera(spot);
  let seconds = 0;
  let preview:
    { species: string; coatId: string; model: CharacterModel } | undefined;

  function showPreview(dtSeconds: number) {
    preview?.model.update({
      position: spot,
      facing: "down",
      walking: false,
      face: "default",
      lift: 0,
      dtSeconds,
    });
  }

  function removePreview() {
    preview?.model.object.removeFromParent();
    preview?.model.dispose();
    preview = undefined;
  }

  return {
    scene,
    camera,
    resize,
    setPreview(species, coatId) {
      // The same critter again goes on breathing instead of starting over.
      if (preview?.species === species && preview.coatId === coatId) {
        return;
      }
      removePreview();
      const { description, coat } = describePlayer({ species, colour: coatId });
      const rig = rigs.get(description.id);
      const model = createCharacterModel(description, { rig, coat });
      preview = { species, coatId, model };
      scene.add(model.object);
      showPreview(0);
    },
    update(dtSeconds) {
      seconds += dtSeconds;
      placeAt(seconds);
      showPreview(dtSeconds);
    },
    dispose() {
      removePreview();
      mapScene.dispose();
    },
  };
}
