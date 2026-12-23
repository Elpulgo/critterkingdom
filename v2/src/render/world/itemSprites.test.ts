import { readFileSync } from "node:fs";
import { Mesh, MeshLambertMaterial, type Object3D, Texture } from "three";
import { expect, it } from "vitest";
import { parseEnemies } from "../../rules/combat/enemies";
import { Vec } from "../../rules/geom/geom";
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

/** A berry on flat ground, and right of it a plank on a ledge of height 0.5. */
function berryAndPlank(): GameMap {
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
        objects: [item(1, 64, "berry"), item(2, 320, "plank"), ledge],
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
const heartPicture = "sprites/ui/icons/heart_64.png";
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

/** Pot 1 on cell (0, 0), which holds a plank, and pot 2 on cell (2, 1). */
function twoPots(): GameMap {
  const pot = (id: number, col: number, row: number, holds: string) => ({
    id,
    type: "pot",
    x: col * 128,
    y: row * 128,
    width: 128,
    height: 128,
    properties: [{ name: "holds", value: holds }],
  });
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
        objects: [pot(1, 0, 0, "plank"), pot(2, 2, 1, "")],
      },
    ],
  });
}

it.each([
  { left: "plank", pot: 1, picture: starPicture, at: [0.5, 0, 0.5] },
  { left: "heart", pot: 2, picture: heartPicture, at: [2.5, 0, 1.5] },
])(
  "the $left a pot left is on its cell from the lift until it is picked up",
  async ({ left, pot, picture, at }) => {
    const items = await createItemSprites(twoPots(), catalog, loadImage, [
      { item: "heart", chance: 0.5 },
      { item: "berry", chance: 0.2 },
    ]);
    const lying = new Map<number, string>();
    const update = () =>
      items.update(
        () => false,
        (objectId) => lying.get(objectId),
      );

    update();
    expect(shownIn(items.object)).toEqual({});

    lying.set(pot, left);
    update();
    expect(shownIn(items.object)).toEqual({ [picture]: at });

    lying.delete(pot);
    update();
    expect(shownIn(items.object)).toEqual({});
  },
);

it("a berry that an enemy dropped is on the ground at its feet until it is picked up", async () => {
  const definitions = parseEnemies(
    JSON.parse(
      readFileSync(
        new URL("../../../../assets/data/enemies.json", import.meta.url),
        "utf8",
      ),
    ),
  );
  const slime = {
    id: 1,
    type: "enemy",
    x: 64,
    y: 64,
    point: true,
    properties: [{ name: "enemy", value: "sulky_slime" }],
  };
  // All of the lower row.
  const ledge = {
    id: 2,
    type: "height_area",
    x: 0,
    y: 128,
    width: 384,
    height: 128,
    properties: [{ name: "height", value: 0.5 }],
  };
  const map = parseMap({
    orientation: "orthogonal",
    width: 3,
    height: 2,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [],
    layers: [{ name: "objects", type: "objectgroup", objects: [slime, ledge] }],
  });
  const items = await createItemSprites(
    map,
    catalog,
    loadImage,
    [],
    definitions,
  );
  // From an enemy that stood against the ledge, not on it.
  const berry = { itemId: "berry", pos: new Vec(1.25, 1) };
  const heart = { itemId: "heart", pos: new Vec(2.5, 1.5) };
  const show = (...drops: (typeof berry)[]) =>
    items.update(
      () => false,
      () => undefined,
      0,
      drops,
    );

  show(berry, heart);
  expect(shownIn(items.object)).toEqual({
    [berryPicture]: [1.25, 0, 1],
    [heartPicture]: [2.5, 0.5, 1.5],
  });

  show(heart);
  expect(shownIn(items.object)).toEqual({ [heartPicture]: [2.5, 0.5, 1.5] });
});
