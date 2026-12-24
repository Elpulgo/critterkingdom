import { Group, type Object3D } from "three";
import {
  type BossImages,
  type BossPictures,
  createBossPictures,
} from "../render/models/bossPictures";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import { WORLD_PIXELS_PER_UNIT } from "../rules/anim/pose";
import { bossLook } from "../rules/combat/look";
import type { GameMap } from "../rules/world/tilemap";
import type { DrawnBoss } from "./actors";

/** The 3D models of the bosses of one map. */
export interface BossModels {
  /** What to add to the scene. */
  readonly object: Object3D;
  /**
   * Shows exactly the bosses that have a state, each where it is and doing what
   * the state says. The seconds are the game time of the fight, so that a wind-up
   * and a roll hold still when the fight does, and the animations advance by
   * dtSeconds.
   */
  update(
    states: readonly DrawnBoss[],
    seconds: number,
    dtSeconds: number,
  ): void;
  /** Frees what the models hold on the GPU, but not the images. */
  dispose(): void;
}

interface BossModel {
  readonly model: CharacterModel;
  readonly pictures: BossPictures;
}

/**
 * Creates a hidden model for each boss marker of the map. Throws, naming the boss,
 * for a marker whose boss has no model.
 */
export function createBossModels(
  map: Pick<GameMap, "bosses">,
  images: BossImages,
): BossModels {
  const object = new Group();
  object.name = "bosses";
  /** By the object id of the marker. */
  const models = new Map<number, BossModel>();
  for (const { objectId, bossId } of map.bosses) {
    const model = createCharacterModel(describeCharacter("boss", bossId));
    const pictures = createBossPictures(model.object, images);
    model.object.visible = false;
    models.set(objectId, { model, pictures });
    object.add(model.object);
  }

  return {
    object,
    update(states, seconds, dtSeconds) {
      const present = new Map(states.map((state) => [state.objectId, state]));
      for (const [objectId, boss] of models) {
        const state = present.get(objectId);
        boss.model.object.visible = state !== undefined;
        if (state) {
          show(boss, state, seconds, dtSeconds);
        }
      }
    },
    dispose() {
      for (const { model, pictures } of models.values()) {
        model.dispose();
        pictures.dispose();
      }
    },
  };
}

function show(
  { model, pictures }: BossModel,
  { position, bossId, stage, hungry, friend }: DrawnBoss,
  seconds: number,
  dtSeconds: number,
): void {
  const { offset, scale, spin, face, marked } = bossLook(
    bossId,
    stage,
    hungry,
    friend,
    seconds,
  );
  model.update({
    position: {
      x: position.x + offset.x,
      y: position.y,
      z: position.z + offset.z,
    },
    // As in v1, a boss always shows its face, and its stages say how it moves.
    facing: "down",
    walking: false,
    face,
    // Not in the position, because its shadow stays on the ground.
    lift: offset.y * WORLD_PIXELS_PER_UNIT,
    scale,
    spin,
    dtSeconds,
  });
  pictures.showMarks(marked ? model.overhead().y - position.y : undefined);
  pictures.showFlowers(friend);
}
