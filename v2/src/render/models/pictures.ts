/** The flat pictures shown with a character model: its emote and its effect. */
import { MathUtils, type Object3D, type Texture } from "three";
import { restPose, WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  groundStretch,
  uprightStretch,
  WHOLE_IMAGE,
  writeGroundQuad,
  writeUprightQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh } from "../sprites/spriteMesh";

/** How wide and high an emote is drawn, in world pixels. */
const EMOTE_SIZE = 8;

/**
 * How far an emote's top edge is above the character, in world pixels as the
 * camera sees them. That leaves 2 of them free below the emote.
 */
const EMOTE_RISE = 10;

/**
 * The camera never turns and always looks down by the same angle, so a picture
 * can be made to face it once and for all.
 */
const PITCH = MathUtils.degToRad(CAMERA_PITCH_DEGREES);

/** A picture that costs one draw call while it shows, and none otherwise. */
interface Picture {
  /** Shows the picture, or takes it away. The texture stays the caller's. */
  setTexture(texture: Texture | undefined): void;
  /** Frees the geometry and the material, but not the texture. */
  dispose(): void;
}

export interface Emote extends Picture {
  isShown(): boolean;
  /** Places it above the top of the character, in world units from the feet. */
  placeAbove(top: number): void;
}

export interface Effect extends Picture {
  /** Makes it a square of this many world pixels, as the camera sees it. */
  setSize(worldPixels: number): void;
}

/** Creates the emote of the character whose feet are at this object. */
export function createEmote(object: Object3D): Emote {
  const { mesh, vertices, showQuads, dispose } = createSpriteMesh(1);
  // It hangs down from the middle of its top edge.
  const box = new Rect(
    new Vec(-EMOTE_SIZE / 2, 0),
    new Vec(EMOTE_SIZE / 2, EMOTE_SIZE),
  );
  const pose = restPose({
    name: "emote",
    image: "",
    box,
    pivot: new Vec(0, 0),
  });
  const stretch = uprightStretch(PITCH);
  return {
    setTexture: (texture) => showOn(object, mesh, texture),
    isShown: () => mesh.parent !== null,
    placeAbove(top) {
      // The quad moves and not the mesh, which has to stay at the feet to be
      // drawn right after the character. The lift gets stretched, but the
      // character is not, so its top must be as high as it was.
      const lift = (top * WORLD_PIXELS_PER_UNIT) / stretch + EMOTE_RISE;
      writeUprightQuad(vertices, 0, pose, WHOLE_IMAGE, { lift, stretch });
      showQuads(1);
    },
    dispose,
  };
}

/** Creates the effect on the ground around the feet, which are at this object. */
export function createEffect(object: Object3D): Effect {
  const { mesh, vertices, showQuads, dispose } = createSpriteMesh(1);
  return {
    setTexture: (texture) => showOn(object, mesh, texture),
    setSize(worldPixels) {
      const size = new Vec(worldPixels, worldPixels * groundStretch(PITCH));
      writeGroundQuad(vertices, 0, size, WHOLE_IMAGE);
      showQuads(1);
    },
    dispose,
  };
}

function showOn(
  object: Object3D,
  mesh: ReturnType<typeof createSpriteMesh>["mesh"],
  texture: Texture | undefined,
): void {
  if (texture) {
    mesh.material.map = texture;
    object.add(mesh);
  } else {
    mesh.removeFromParent();
  }
}
