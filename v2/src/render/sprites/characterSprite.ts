import {
  type Camera,
  Euler,
  Group,
  type Object3D,
  Quaternion,
  type Texture,
} from "three";
import { type ActionName, Animator } from "../../rules/anim/animator";
import type { Character } from "../../rules/anim/character";
import { type Face, posedTop } from "../../rules/anim/face";
import { type PartPose, WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { type Facing, viewFrom } from "../../rules/entity/facing";
import type { WorldPoint } from "../../rules/world/space";
import type { Atlas } from "./atlas";
import { createAttachments } from "./attachments";
import { uprightStretch, writeSpriteVertices } from "./spriteGeometry";
import { createSpriteMesh } from "./spriteMesh";

/** How wide v1 draws the shadow under a critter, in world pixels. */
const CRITTER_SHADOW_WIDTH = 10;

/** Between the character and what is shown over its head, in world pixels. */
const OVERHEAD_GAP = 1;

/** What a character does and shows at one moment. */
export interface CharacterState {
  /** Where the feet are, or the ground below them when the parts are lifted. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  readonly walking: boolean;
  /** What plays on top of idle and walk, and how many seconds into it. */
  readonly action?: { readonly name: ActionName; readonly seconds: number };
  readonly face: Face;
  /** How high the parts are above the ground, in world pixels. */
  readonly lift: number;
  /** How far the animations advance; 0 for a frame without a new tick. */
  readonly dtSeconds: number;
}

export interface CharacterSpriteOptions {
  /** In world pixels; a critter's if left out. */
  readonly shadowWidth?: number;
}

export interface CharacterSprite {
  /** What to add to the scene. */
  readonly object: Object3D;
  /** Poses the character for the next frame, as the camera sees it. */
  update(state: CharacterState, camera: Camera): void;
  /** The point just above the top of the character, as the last update drew it. */
  overhead(): WorldPoint;
  /**
   * Puts a hat on the character's head, or takes it off. A character without a
   * head shows none. What is put on shows from the next update, and what is
   * taken off is gone at once, for emotes and effects too. Their textures come
   * from the asset loader, and the sprite never frees them.
   */
  setHat(texture: Texture | undefined): void;
  /** Shows an emote above the character, or takes it away. */
  setEmote(texture: Texture | undefined): void;
  /**
   * Shows a square effect of this size, in world pixels, or takes it away. It
   * lies on the ground with its middle at the feet, also when the parts are
   * lifted.
   */
  setEffect(texture: Texture | undefined, sizeWorldPixels: number): void;
  /**
   * Frees what the sprite holds on the GPU: its atlas texture too, but not the
   * textures of its hat, emote and effect.
   */
  dispose(): void;
}

/**
 * Creates a character that stands upright in the 3D world and turns to the
 * camera. All its parts and its shadow are one mesh, so it costs one draw call;
 * a hat, an emote and an effect cost one more each while they show. It shows
 * nothing before its first update. The texture holds the atlas's pixels, with
 * the bottom row first.
 */
export function createCharacterSprite(
  character: Character,
  atlasTexture: Texture,
  atlas: Atlas,
  { shadowWidth = CRITTER_SHADOW_WIDTH }: CharacterSpriteOptions = {},
): CharacterSprite {
  const animator = new Animator(character);
  const views = [...character.layout.views.values()];
  const mostParts = Math.max(...views.map(({ parts }) => parts.length));
  const body = createSpriteMesh(mostParts + 1, atlasTexture);
  const object = new Group();
  object.add(body.mesh);
  // Created after the body, so three.js draws them after it.
  const attachments = createAttachments(object);
  let drawnPoses: readonly PartPose[] = [];
  let drawnLift = 0;
  let drawnStretch = 1;

  return {
    object,
    update(state, camera) {
      const { position, facing, walking, action, face, lift } = state;
      animator.update(state.dtSeconds, walking);
      animator.setAction(action?.name, action?.seconds ?? 0);

      const { yaw, pitch } = anglesOf(camera);
      object.position.set(position.x, position.y, position.z);
      object.rotation.y = yaw;
      const { name, mirrored } = viewFrom(facing, yaw);
      const poses = animator.pose(name);
      drawnPoses = poses;
      drawnLift = lift;
      drawnStretch = uprightStretch(pitch);
      body.showQuads(
        writeSpriteVertices(body.vertices, poses, atlas, {
          mirrored,
          face,
          lift,
          stretch: drawnStretch,
          shadowWidth,
        }),
      );
      attachments.update(poses, { mirrored, lift, pitch });
    },
    overhead() {
      const { x, y, z } = object.position;
      const above = drawnLift - posedTop(drawnPoses) + OVERHEAD_GAP;
      return { x, y: y + (above / WORLD_PIXELS_PER_UNIT) * drawnStretch, z };
    },
    setHat: attachments.setHat,
    setEmote: attachments.setEmote,
    setEffect: attachments.setEffect,
    dispose() {
      body.dispose();
      attachments.dispose();
      atlasTexture.dispose();
    },
  };
}

const cameraTurn = new Quaternion();
const cameraAngles = new Euler();

/**
 * How far the camera is turned about the vertical axis, counterclockwise seen
 * from above, and how far it looks up (or down, when negative), in radians.
 */
function anglesOf(camera: Camera): { yaw: number; pitch: number } {
  camera.getWorldQuaternion(cameraTurn);
  const { x, y } = cameraAngles.setFromQuaternion(cameraTurn, "YXZ");
  return { yaw: y, pitch: x };
}
