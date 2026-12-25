import { Group, MathUtils, type Object3D, type Texture } from "three";
import { WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import { centreOf } from "../../rules/world/markerObject";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  groundStretch,
  WHOLE_IMAGE,
  writeGroundQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh, type SpriteMesh } from "../sprites/spriteMesh";
import { groundHeights } from "./terrain";

/** How far inside its slot v1 keeps a sticker, in world pixels. */
const INSET = 1;

/**
 * The largest square, as the camera sees it, that lies inside a slot: as deep as
 * the slot and less wide, because the camera sees the depth of the ground too
 * short. Every sticker drawing is a square.
 */
const DEPTH = WORLD_PIXELS_PER_UNIT - 2 * INSET;
/** How much of its depth something is wide that looks square to the camera. */
const SQUEEZE = 1 / groundStretch(MathUtils.degToRad(CAMERA_PITCH_DEGREES));
const SIZE = new Vec(DEPTH * SQUEEZE, DEPTH);

/**
 * The dashed square on an empty slot, as v1 draws it: how far inside the slot it
 * lies, how thick its line is, and how long a dash and the gap after it are, all
 * in world pixels.
 */
const MARK = { inset: 1.5, line: 0.5, dash: 2, gap: 1 };
/** How much of the wall the white mark covers, from 0 to 1, as in v1. */
const MARK_OPACITY = 0.35;

/** The stickers on the walls of one map, and the marks where one can go. */
export interface WallStickers {
  /** What to add to the scene. Nothing shows before the first update. */
  readonly object: Object3D;
  /**
   * Shows on each wall slot the sticker that stickerOn gives for its object id,
   * and the mark on a slot without one or with one that has no drawing.
   */
  update(stickerOn: (objectId: number) => string | undefined): void;
  /**
   * Frees what the stickers and the marks hold on the GPU. The images can be drawn
   * again: they are the asset loader's, and three.js uploads them again.
   */
  dispose(): void;
}

/**
 * Creates the places for stickers on the wall slots of the map. Stickers and marks
 * lie flat on top of the wall, which terrain.ts raises above the map's own height.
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
  const heightOf = groundHeights(map);
  const slots = map.wallSlots.map(({ objectId, rect }) => {
    const sprite = createSpriteMesh(1);
    writeGroundQuad(sprite.vertices, 0, SIZE, WHOLE_IMAGE);
    sprite.showQuads(1);
    const mark = createMark();
    const { x, y, z } = toWorld(centreOf(rect), heightOf(rect.min));
    sprite.mesh.position.set(x, y, z);
    mark.mesh.position.set(x, y, z);
    return { objectId, sprite, mark };
  });

  return {
    object,
    update(stickerOn) {
      for (const { objectId, sprite, mark } of slots) {
        const drawing = drawings.get(stickerOn(objectId) ?? "");
        if (drawing) {
          sprite.mesh.material.map = drawing;
          object.add(sprite.mesh);
          mark.mesh.removeFromParent();
        } else {
          object.add(mark.mesh);
          sprite.mesh.removeFromParent();
        }
      }
    },
    dispose() {
      slots.forEach(({ sprite, mark }) => {
        sprite.dispose();
        mark.dispose();
      });
      // Also those that a slot showed before its sticker changed.
      drawings.forEach((drawing) => drawing.dispose());
    },
  };
}

/** The faint dashed square that shows where a sticker can go. */
function createMark(): SpriteMesh {
  const dashes = markDashes();
  const mark = createSpriteMesh(dashes.length);
  dashes.forEach(({ min, max }, index) => {
    const size = max.sub(min);
    const middle = min.add(size.scale(1 / 2));
    writeGroundQuad(
      mark.vertices,
      index,
      new Vec(size.x * SQUEEZE, size.y),
      WHOLE_IMAGE,
      new Vec(middle.x * SQUEEZE, middle.y),
    );
  });
  mark.showQuads(dashes.length);
  mark.mesh.material.opacity = MARK_OPACITY;
  return mark;
}

/** The dashes along the four sides, in world pixels from the middle of the slot. */
function markDashes(): Rect[] {
  const { inset, line, dash, gap } = MARK;
  const end = WORLD_PIXELS_PER_UNIT / 2 - inset;
  const dashes: Rect[] = [];
  for (let from = -end; from < end; from += dash + gap) {
    const to = Math.min(from + dash, end);
    for (const side of [-end, end - line]) {
      dashes.push(
        new Rect(new Vec(from, side), new Vec(to, side + line)),
        new Rect(new Vec(side, from), new Vec(side + line, to)),
      );
    }
  }
  return dashes;
}
