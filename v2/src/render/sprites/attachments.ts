import type { Object3D, Texture } from "three";
import { posedTop } from "../../rules/anim/face";
import { hatPose } from "../../rules/anim/hat";
import { type PartPose, restPose } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import {
  type Drawing,
  groundStretch,
  type SpriteVertices,
  uprightStretch,
  writeGroundQuad,
  writeUprightQuad,
} from "./spriteGeometry";
import { createSpriteMesh } from "./spriteMesh";

/** How large a hat is drawn, in world pixels. */
const HAT_SIZE = new Vec(16, 16);

/** How wide and high an emote is drawn, in world pixels. */
const EMOTE_SIZE = 8;

/** How far an emote's top edge is above the posed parts, in world pixels. */
const EMOTE_RISE = 10;

/** All of an image, whatever its size in pixels. */
const WHOLE_IMAGE: Drawing = {
  image: new Rect(new Vec(0, 0), new Vec(1, 1)),
  sheet: { width: 1, height: 1 },
};

/** How the character's parts are drawn in this frame. */
export interface AttachmentOptions {
  /** Whether the character is flipped about its feet. */
  readonly mirrored: boolean;
  /** How high the parts are above the ground, in world pixels. */
  readonly lift: number;
  /** How far the camera looks up, or down when negative, in radians. */
  readonly pitch: number;
}

/** The hat, the emote and the effect of one character; see CharacterSprite. */
export interface Attachments {
  setHat(texture: Texture | undefined): void;
  setEmote(texture: Texture | undefined): void;
  setEffect(texture: Texture | undefined, sizeWorldPixels: number): void;
  /** Places what is attached on the posed character. */
  update(poses: readonly PartPose[], options: AttachmentOptions): void;
  /** Frees the geometries and the materials, but not the shared textures. */
  dispose(): void;
}

/**
 * Creates the attachments of the character whose object this is; at first there
 * are none. Each is a mesh under the object while it shows. Call it after the
 * character's own mesh is created, so that they are drawn after it.
 */
export function createAttachments(object: Object3D): Attachments {
  let effectSize = 0;
  // three.js draws them in the order they are created here.
  const hat = createAttachment(object, writeHat);
  const effect = createAttachment(object, (target, _poses, { pitch }) => {
    const size = new Vec(effectSize, effectSize * groundStretch(pitch));
    writeGroundQuad(target, 0, size, WHOLE_IMAGE);
    return true;
  });
  const emote = createAttachment(object, writeEmote);
  const all = [hat, effect, emote];

  return {
    setHat: hat.setTexture,
    setEmote: emote.setTexture,
    setEffect(texture, sizeWorldPixels) {
      effectSize = sizeWorldPixels;
      effect.setTexture(texture);
    },
    update(poses, options) {
      all.forEach((attachment) => attachment.update(poses, options));
    },
    dispose() {
      all.forEach((attachment) => attachment.dispose());
    },
  };
}

/** Writes an attachment's quad; false when it has no place on the character. */
type WriteAttachment = (
  target: SpriteVertices,
  poses: readonly PartPose[],
  options: AttachmentOptions,
) => boolean;

/** One quad that is under the object only while it has a texture and a place. */
function createAttachment(object: Object3D, write: WriteAttachment) {
  const { mesh, vertices, showQuads, dispose } = createSpriteMesh(1);
  let attached = false;
  return {
    setTexture(texture: Texture | undefined) {
      attached = texture !== undefined;
      if (texture) {
        mesh.material.map = texture;
      } else {
        mesh.removeFromParent();
      }
    },
    update(poses: readonly PartPose[], options: AttachmentOptions) {
      if (!attached) {
        return;
      }
      if (!write(vertices, poses, options)) {
        mesh.removeFromParent();
        return;
      }
      showQuads(1);
      if (mesh.parent !== object) {
        object.add(mesh);
      }
    },
    dispose,
  };
}

function writeHat(
  target: SpriteVertices,
  poses: readonly PartPose[],
  { mirrored, lift, pitch }: AttachmentOptions,
): boolean {
  const hat = hatPose(poses, HAT_SIZE);
  if (!hat) {
    return false;
  }
  writeUprightQuad(
    target,
    0,
    { ...hat, mirrored: hat.mirrored !== mirrored },
    WHOLE_IMAGE,
    { lift, stretch: uprightStretch(pitch) },
  );
  return true;
}

/** An emote is never mirrored, so its drawing reads the same either way. */
function writeEmote(
  target: SpriteVertices,
  poses: readonly PartPose[],
  { lift, pitch }: AttachmentOptions,
): boolean {
  const top = posedTop(poses) - EMOTE_RISE;
  const emote = restPose({
    name: "emote",
    image: "",
    box: new Rect(
      new Vec(-EMOTE_SIZE / 2, top),
      new Vec(EMOTE_SIZE / 2, top + EMOTE_SIZE),
    ),
    pivot: new Vec(0, 0),
  });
  writeUprightQuad(target, 0, emote, WHOLE_IMAGE, {
    lift,
    stretch: uprightStretch(pitch),
  });
  return true;
}
