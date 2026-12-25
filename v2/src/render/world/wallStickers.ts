import { Group, MathUtils, type Object3D, type Texture } from "three";
import { WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { Vec } from "../../rules/geom/geom";
import { centreOf } from "../../rules/world/markerObject";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  groundStretch,
  WHOLE_IMAGE,
  writeGroundQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh } from "../sprites/spriteMesh";

/** How far inside its slot v1 keeps a sticker, in world pixels. */
const INSET = 1;

/**
 * The largest square, as the camera sees it, that lies inside a slot: as deep as
 * the slot and less wide, because the camera sees the depth of the ground too
 * short. Every sticker drawing is a square.
 */
const DEPTH = WORLD_PIXELS_PER_UNIT - 2 * INSET;
const SIZE = new Vec(
  DEPTH / groundStretch(MathUtils.degToRad(CAMERA_PITCH_DEGREES)),
  DEPTH,
);

/** The stickers on the walls of one map. */
export interface WallStickers {
  /** What to add to the scene. No sticker shows before the first update. */
  readonly object: Object3D;
  /**
   * Shows on each wall slot the sticker that stickerOn gives for its object id,
   * and nothing on a slot without one or with one that has no drawing.
   */
  update(stickerOn: (objectId: number) => string | undefined): void;
  /**
   * Frees what the stickers hold on the GPU. The images can be drawn again: they
   * are the asset loader's, and three.js uploads them again.
   */
  dispose(): void;
}

/**
 * Creates the places for stickers on the wall slots of the map. They lie flat, at
 * the map's height for the cell. The raised walls of terrain.ts hide them there.
 *
 * The drawings of all stickerIds come from loadImage, by their path in the
 * assets, so that a slot can change to any of them at once; rejects when it does.
 * A map without wall slots loads none.
 */
export async function createWallStickers(
  map: GameMap,
  stickerIds: readonly string[],
  loadImage: (path: string) => Promise<Texture>,
): Promise<WallStickers> {
  const drawings = new Map(
    await Promise.all(
      (map.wallSlots.length > 0 ? stickerIds : []).map(
        async (id) =>
          [id, await loadImage(`sprites/stickers/${id}.png`)] as const,
      ),
    ),
  );

  const object = new Group();
  const slots = map.wallSlots.map(({ objectId, rect }) => {
    const sprite = createSpriteMesh(1);
    writeGroundQuad(sprite.vertices, 0, SIZE, WHOLE_IMAGE);
    sprite.showQuads(1);
    const ground = map.heightAt(rect.min.x, rect.min.y);
    const { x, y, z } = toWorld(centreOf(rect), ground);
    sprite.mesh.position.set(x, y, z);
    return { objectId, sprite };
  });

  return {
    object,
    update(stickerOn) {
      for (const { objectId, sprite } of slots) {
        const drawing = drawings.get(stickerOn(objectId) ?? "");
        if (drawing) {
          sprite.mesh.material.map = drawing;
          object.add(sprite.mesh);
        } else {
          sprite.mesh.removeFromParent();
        }
      }
    },
    dispose() {
      slots.forEach(({ sprite }) => sprite.dispose());
      // Also those that a slot showed before its sticker changed.
      drawings.forEach((drawing) => drawing.dispose());
    },
  };
}
