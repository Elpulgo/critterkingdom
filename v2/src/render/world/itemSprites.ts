import { Group, MathUtils, type Object3D, type Texture } from "three";
import { restPose } from "../../rules/anim/pose";
import { type Drop, HEART } from "../../rules/combat/drops";
import { Rect, Vec } from "../../rules/geom/geom";
import type { Catalog } from "../../rules/inventory/catalog";
import type { ItemSpawn } from "../../rules/world/markers";
import { potCentre, potContents } from "../../rules/world/pots";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { disposeObject3D } from "../dispose";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  uprightStretch,
  WHOLE_IMAGE,
  writeUprightQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh, type SpriteMesh } from "../sprites/spriteMesh";

/**
 * Where v1 draws an item's pickup image, in world pixels from its place on the
 * ground, with y growing downwards.
 */
const PICKUP_BOX = new Rect(new Vec(-6, -11), new Vec(6, 1));

/** What a heart that a pot left is drawn with, under sprites/ui/. */
const HEART_PICTURE = "icons/heart_64";

/** What an item without a pickup image is drawn with, under sprites/ui/. */
const STAR = "icons/star_64";
/** Where v1 draws that star when it is at its largest. */
const STAR_BOX = new Rect(new Vec(-4, -7), new Vec(4, 1));
/** How long v1's star takes to shrink to half its size and grow back. */
const PULSE_SECONDS = 1.2;

/** The items lying on one map, those that lifted pots left too. */
export interface ItemSprites {
  /** What to add to the scene. No item shows before the first update. */
  readonly object: Object3D;
  /**
   * Shows exactly the items of the map for which shown is true, and on the cell
   * of each pot what leftByPot gives for its object id. The stars pulse on by
   * dtSeconds.
   */
  update(
    shown: (spawn: ItemSpawn) => boolean,
    leftByPot?: (objectId: number) => string | undefined,
    dtSeconds?: number,
  ): void;
  /**
   * Frees what the sprites hold on the GPU. The images can be drawn again: they
   * are the asset loader's, and three.js uploads them again.
   */
  dispose(): void;
}

/** An item that can lie at a place. */
interface LyingItem {
  readonly itemId: string;
  readonly pos: Vec;
  /** Whether the item lies there now. */
  readonly isShown: (
    shown: (spawn: ItemSpawn) => boolean,
    leftByPot: (objectId: number) => string | undefined,
  ) => boolean;
}

/**
 * Creates an upright sprite for every item of the map, on the ground at its
 * place, and for everything that each pot can leave, by its holds or potDrops, on
 * the pot's cell: the item's pickup image, a heart, or a star for an item without
 * an image. The images come from loadImage, by their path in the assets; rejects
 * when it does.
 *
 * The sprites are made for the game's camera, which never turns.
 */
export async function createItemSprites(
  map: GameMap,
  catalog: Catalog,
  loadImage: (path: string) => Promise<Texture>,
  potDrops: readonly Drop[] = [],
): Promise<ItemSprites> {
  const pictures = catalog.pickups().set(HEART, HEART_PICTURE);
  const lyingItems: LyingItem[] = [
    ...map.items.map((spawn) => ({
      itemId: spawn.itemId,
      pos: spawn.pos,
      isShown: (shown: (spawn: ItemSpawn) => boolean) => shown(spawn),
    })),
    ...map.puzzles
      .filter(({ kind }) => kind === "pot")
      .flatMap((pot) =>
        potContents(pot, potDrops).map((itemId): LyingItem => ({
          itemId,
          pos: potCentre(pot),
          isShown: (_, leftByPot) => leftByPot(pot.objectId) === itemId,
        })),
      ),
  ];
  const textures = await Promise.all(
    lyingItems.map(({ itemId }) =>
      loadImage(`sprites/ui/${pictures.get(itemId) ?? STAR}.png`),
    ),
  );

  const object = new Group();
  const sprites = lyingItems.map(({ itemId, pos, isShown }, i) => {
    const isStar = !pictures.has(itemId);
    const sprite = createSpriteMesh(1, textures[i]);
    drawItem(sprite, isStar ? STAR_BOX : PICKUP_BOX);
    const { mesh } = sprite;
    const ground = map.heightAt(Math.floor(pos.x), Math.floor(pos.y));
    const place = toWorld(pos, ground);
    mesh.position.set(place.x, place.y, place.z);
    mesh.visible = false;
    object.add(mesh);
    return { isShown, isStar, sprite };
  });

  let seconds = 0;
  return {
    object,
    update(shown, leftByPot = () => undefined, dtSeconds = 0) {
      seconds = (seconds + dtSeconds) % PULSE_SECONDS;
      const pulse =
        0.75 + 0.25 * Math.sin((seconds / PULSE_SECONDS) * 2 * Math.PI);
      for (const { isShown, isStar, sprite } of sprites) {
        sprite.mesh.visible = isShown(shown, leftByPot);
        if (isStar && sprite.mesh.visible) {
          drawItem(sprite, STAR_BOX, pulse);
        }
      }
    },
    dispose() {
      disposeObject3D(object);
    },
  };
}

/**
 * Draws all of the image upright in the box, or smaller around the middle of the
 * box at a scale below 1.
 */
function drawItem(
  { vertices, showQuads }: SpriteMesh,
  box: Rect,
  scale = 1,
): void {
  const pivot = box.min.add(box.max).scale(1 / 2);
  const pose = {
    ...restPose({ name: "item", image: "", box, pivot }),
    scaleX: scale,
    scaleY: scale,
  };
  writeUprightQuad(vertices, 0, pose, WHOLE_IMAGE, {
    lift: 0,
    stretch: uprightStretch(MathUtils.degToRad(CAMERA_PITCH_DEGREES)),
  });
  showQuads(1);
}
