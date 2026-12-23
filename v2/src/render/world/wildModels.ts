import type { Scene, Texture } from "three";
import { WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import type { Facing } from "../../rules/entity/facing";
import type { WorldPoint } from "../../rules/world/space";
import {
  type CharacterModel,
  createCharacterModel,
} from "../models/characterModel";
import { describeCharacter } from "../models/roster";

/** How wide the sparkle of a rare critter is, in world pixels. */
const SPARKLE_SIZE = 12;

/** A wild critter as it is in one frame. */
export interface WildModelState {
  /** The same in every frame, and never that of another critter. */
  readonly id: number;
  readonly speciesId: string;
  /** Whether it sparkles. */
  readonly rare: boolean;
  /** Where its feet are when it does not hop, on top of the ground there. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  /** How high above position it is, in world units. */
  readonly hopHeight: number;
  readonly hopping: boolean;
  /** Whether it has a heart over it. */
  readonly cheered: boolean;
}

/** The pictures shown with the critters; they stay the caller's. */
export interface WildPictures {
  /** On the ground around a rare critter. */
  readonly sparkle: Texture;
  /** Over a critter that is cheered. */
  readonly heart: Texture;
}

/** The models of the wild critters on one map. */
export interface WildModels {
  /**
   * Shows exactly these critters, with their animations dtSeconds further. The
   * model of a critter that is no longer among them is freed. Throws, naming the
   * species, when one has no model.
   */
  update(critters: readonly WildModelState[], dtSeconds: number): void;
  /** Takes every model out of the scene and frees what it holds on the GPU. */
  dispose(): void;
}

/**
 * Makes the wild critters of a map visible in its scene, none before the first
 * update.
 */
export function createWildModels(
  scene: Scene,
  { sparkle, heart }: WildPictures,
): WildModels {
  const models = new Map<number, CharacterModel>();

  function appear({ id, speciesId, rare }: WildModelState): CharacterModel {
    const model = createCharacterModel(describeCharacter("wild", speciesId));
    if (rare) {
      model.setEffect(sparkle, SPARKLE_SIZE);
    }
    scene.add(model.object);
    models.set(id, model);
    return model;
  }

  function leave(id: number, model: CharacterModel) {
    scene.remove(model.object);
    model.dispose();
    models.delete(id);
  }

  return {
    update(critters, dtSeconds) {
      const present = new Set(critters.map(({ id }) => id));
      for (const [id, model] of models) {
        if (!present.has(id)) {
          leave(id, model);
        }
      }
      for (const critter of critters) {
        const { id, position, facing, hopHeight, hopping, cheered } = critter;
        const known = models.get(id);
        const model = known ?? appear(critter);
        model.setEmote(cheered ? heart : undefined);
        model.update({
          position,
          facing,
          walking: hopping,
          face: "default",
          lift: hopHeight * WORLD_PIXELS_PER_UNIT,
          // As in v1, the id shifts the animations, so that critters that
          // appear together do not blink in step.
          dtSeconds: known ? dtSeconds : dtSeconds + id,
        });
      }
    },
    dispose() {
      models.forEach((model, id) => leave(id, model));
    },
  };
}
