import { Mesh, MeshLambertMaterial, type Object3D, Texture } from "three";
import { expect, it } from "vitest";
import { parseCatalog } from "../../rules/inventory/catalog";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { createItemSprites } from "./itemSprites";

const catalog = parseCatalog([
  {
    id: "berry",
    name: { en: "Berry", sv: "Bär" },
    icon: "berry",
    pickup: "icons/berry_64",
  },
  { id: "plank", name: { en: "Plank", sv: "Planka" }, icon: "plank" },
]);

/**
 * A berry on flat ground, and right of it a plank on a ledge of height 0.5. The
 * other objects are there too.
 */
function berryAndPlank(others: object[] = []): GameMap {
  const item = (id: number, x: number, itemId: string) => ({
    id,
    type: "item",
    x,
    y: 192,
    point: true,
    properties: [{ name: "item_id", value: itemId }],
  });
  const ledge = {
    id: 3,
    type: "height_area",
    x: 256,
    y: 128,
    width: 128,
    height: 128,
    properties: [{ name: "height", value: 0.5 }],
  };
  return parseMap({
    orientation: "orthogonal",
    width: 3,
    height: 2,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [],
    layers: [
      {
        name: "objects",
        type: "objectgroup",
        objects: [
          item(1, 64, "berry"),
          item(2, 320, "plank"),
          ledge,
          ...others,
        ],
      },
    ],
  });
}

/** Stands in for the asset loader: a texture with the path as its name. */
async function loadImage(path: string): Promise<Texture> {
  const texture = new Texture();
  texture.name = path;
  return texture;
}

/** Where each item that shows stands, by its picture. */
function shownIn(object: Object3D) {
  const shown: Record<string, number[]> = {};
  object.traverseVisible((child) => {
    if (
      child instanceof Mesh &&
      child.material instanceof MeshLambertMaterial
    ) {
      shown[child.material.map!.name] = child.position.toArray();
    }
  });
  return shown;
}

const berryPicture = "sprites/ui/icons/berry_64.png";
const starPicture = "sprites/ui/icons/star_64.png";

it("an item is on the ground at its place only while it is shown", async () => {
  const items = await createItemSprites(berryAndPlank(), catalog, loadImage);
  expect(shownIn(items.object)).toEqual({});

  items.update(({ itemId }) => itemId === "berry");
  expect(shownIn(items.object)).toEqual({ [berryPicture]: [0.5, 0, 1.5] });

  // The berry is picked up, and the quest of the plank starts.
  items.update(({ itemId }) => itemId === "plank");
  expect(Object.values(shownIn(items.object))).toEqual([[2.5, 0.5, 1.5]]);
});

it("an item without a pickup image is drawn as a star", async () => {
  const items = await createItemSprites(berryAndPlank(), catalog, loadImage);

  items.update(({ itemId }) => itemId === "plank");

  expect(Object.keys(shownIn(items.object))).toEqual([starPicture]);
});

it("the item that a pot hides is on the middle of the pot's cell while it is shown", async () => {
  const pot = {
    id: 4,
    type: "pot",
    x: 160,
    y: 32,
    point: true,
    properties: [{ name: "holds", value: "berry" }],
  };
  const map = berryAndPlank([pot]);
  const items = await createItemSprites(map, catalog, loadImage);

  items.update(({ objectId }) => objectId === 4);

  expect(shownIn(items.object)).toEqual({ [berryPicture]: [1.5, 0, 0.5] });
});
