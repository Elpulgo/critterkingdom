import {
  Group,
  MathUtils,
  type Mesh,
  type Object3D,
  type Texture,
} from "three";
import { restPose } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import type { Catalog } from "../../rules/inventory/catalog";
import type { ItemSpawn } from "../../rules/world/markers";
import { potItems } from "../../rules/world/potItems";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { disposeObject3D } from "../dispose";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  uprightStretch,
  WHOLE_IMAGE,
  writeUprightQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh } from "../sprites/spriteMesh";

/**
 * Where v1 draws an item's pickup image, in world pixels from its place on the
 * ground, with y growing downwards.
 */
const PICKUP_BOX = new Rect(new Vec(-6, -11), new Vec(6, 1));

/** What an item without a pickup image is drawn with, under sprites/ui/. */
const STAR = "icons/star_64";
/** Where v1 draws that star when it is at its largest. */
const STAR_BOX = new Rect(new Vec(-4, -7), new Vec(4, 1));

/** The items lying on one map, and those that its pots hide. */
export interface ItemSprites {
  /** What to add to the scene. No item shows before the first update. */
  readonly object: Object3D;
  /** Shows exactly the items for which shown is true. */
  update(shown: (spawn: ItemSpawn) => boolean): void;
  /**
   * Frees what the sprites hold on the GPU. The images can be drawn again: they
   * are the asset loader's, and three.js uploads them again.
   */
  dispose(): void;
}

/**
 * Creates an upright sprite for every item of the map, also for one in a pot, on
 * the ground at its place: the item's pickup image, or a star for an item without one. The images
 * come from loadImage, by their path in the assets; rejects when it does.
 *
 * The sprites are made for the game's camera, which never turns.
 */
export async function createItemSprites(
  map: GameMap,
  catalog: Catalog,
  loadImage: (path: string) => Promise<Texture>,
): Promise<ItemSprites> {
  const spawns = [...map.items, ...potItems(map.puzzles)];
  const pickups = catalog.pickups();
  const textures = await Promise.all(
    spawns.map(({ itemId }) =>
      loadImage(`sprites/ui/${pickups.get(itemId) ?? STAR}.png`),
    ),
  );

  const object = new Group();
  const sprites = spawns.map((spawn, i) => {
    const box = pickups.has(spawn.itemId) ? PICKUP_BOX : STAR_BOX;
    const mesh = createItemMesh(textures[i], box);
    const { x, y } = spawn.pos;
    const ground = map.heightAt(Math.floor(x), Math.floor(y));
    const place = toWorld(spawn.pos, ground);
    mesh.position.set(place.x, place.y, place.z);
    mesh.visible = false;
    object.add(mesh);
    return { spawn, mesh };
  });

  return {
    object,
    update(shown) {
      for (const { spawn, mesh } of sprites) {
        mesh.visible = shown(spawn);
      }
    },
    dispose() {
      disposeObject3D(object);
    },
  };
}

/** One quad that stands upright, with all of the image in the box. */
function createItemMesh(texture: Texture, box: Rect): Mesh {
  const { mesh, vertices, showQuads } = createSpriteMesh(1, texture);
  const pose = restPose({ name: "item", image: "", box, pivot: new Vec(0, 0) });
  writeUprightQuad(vertices, 0, pose, WHOLE_IMAGE, {
    lift: 0,
    stretch: uprightStretch(MathUtils.degToRad(CAMERA_PITCH_DEGREES)),
  });
  showQuads(1);
  return mesh;
}
