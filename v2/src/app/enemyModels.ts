import { Group, type Object3D, type Texture } from "three";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import { WORLD_PIXELS_PER_UNIT } from "../rules/anim/pose";
import { enemyLook } from "../rules/combat/look";
import type { GameMap } from "../rules/world/tilemap";
import type { EnemyState } from "./actors";

/** The 3D models of the enemies of one map. */
export interface EnemyModels {
  /** What to add to the scene. */
  readonly object: Object3D;
  /**
   * Shows exactly the enemies that have a state, each where it is and doing what
   * the state says. The seconds are the game time of the fight, so that a wind-up
   * holds still when the fight does, and the animations advance by dtSeconds.
   */
  update(
    states: readonly EnemyState[],
    seconds: number,
    dtSeconds: number,
  ): void;
  /** Frees what the models hold on the GPU, but not the image of the sleep. */
  dispose(): void;
}

/**
 * Creates a hidden model for each enemy marker of the map, and shows the image of
 * the sleep above the ones that are asleep. Throws, naming the enemy, for a marker
 * whose enemy has no model.
 */
export function createEnemyModels(map: GameMap, sleep: Texture): EnemyModels {
  const object = new Group();
  object.name = "enemies";
  /** By the object id of the marker. */
  const models = new Map<number, CharacterModel>();
  for (const { objectId, enemyId } of map.enemies) {
    const model = createCharacterModel(describeCharacter("enemy", enemyId));
    model.object.visible = false;
    models.set(objectId, model);
    object.add(model.object);
  }

  return {
    object,
    update(states, seconds, dtSeconds) {
      const present = new Map(states.map((state) => [state.objectId, state]));
      for (const [objectId, model] of models) {
        const state = present.get(objectId);
        model.object.visible = state !== undefined;
        if (state) {
          model.setEmote(state.asleep ? sleep : undefined);
          show(model, state, seconds, dtSeconds);
        }
      }
    },
    dispose() {
      models.forEach((model) => model.dispose());
    },
  };
}

function show(
  model: CharacterModel,
  state: EnemyState,
  seconds: number,
  dtSeconds: number,
): void {
  const { position, facing, walking, enemyId, phase } = state;
  const { offset, scale, face, whiteness } = enemyLook(
    enemyId,
    phase,
    state.defeated,
    state.flash,
    seconds,
    state.asleep,
  );
  model.update({
    position: {
      x: position.x + offset.x,
      y: position.y,
      z: position.z + offset.z,
    },
    facing,
    walking,
    face,
    // Not in the position, because its shadow stays on the ground.
    lift: offset.y * WORLD_PIXELS_PER_UNIT,
    scale,
    whiteness,
    dtSeconds,
  });
}
