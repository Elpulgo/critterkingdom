import { Mesh, MeshLambertMaterial, Texture } from "three";
import { expect, it } from "vitest";
import { parseCatalog } from "../../rules/inventory/catalog";
import { createSession } from "../../rules/session/session";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { createWallStickers, type WallStickers } from "./wallStickers";

/** Wall slot 7 on cell (1, 0), and slot 8 on cell (2, 0). */
function twoSlots(): GameMap {
  const slot = (id: number, col: number) => ({
    id,
    type: "wall_slot",
    x: col * 128,
    y: 0,
    width: 128,
    height: 128,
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
        objects: [slot(7, 1), slot(8, 2)],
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

/**
 * What is drawn on the slots: the picture of each sticker and "mark" for each mark,
 * which has no picture, with their places.
 */
function shownIn({ object }: WallStickers) {
  const shown: [string, number[]][] = [];
  object.traverseVisible((child) => {
    if (
      child instanceof Mesh &&
      child.material instanceof MeshLambertMaterial
    ) {
      shown.push([
        child.material.map?.name ?? "mark",
        child.position.toArray(),
      ]);
    }
  });
  return shown;
}

const frogPicture = "sprites/stickers/frog.png";
const batPicture = "sprites/stickers/bat.png";

it("a wall slot shows only the sticker the session has on it, another after a change, and the mark of an empty place before it and once it is taken down", async () => {
  const slot = { map: "house", objectId: 7 };
  const session = createSession([], parseCatalog([]));
  session.unlockSticker("bat");
  session.unlockSticker("frog");
  const stickers = await createWallStickers(
    twoSlots(),
    ["bat", "frog"],
    loadImage,
  );
  const draw = () =>
    stickers.update((objectId) =>
      session.decoration({ map: "house", objectId }),
    );

  // The middle of each slot's cell. The second slot stays empty.
  const secondMark = ["mark", [2.5, 0, 0.5]];
  draw();
  expect(shownIn(stickers)).toEqual([["mark", [1.5, 0, 0.5]], secondMark]);

  session.decorate(slot, "frog");
  draw();
  expect(shownIn(stickers)).toEqual([[frogPicture, [1.5, 0, 0.5]], secondMark]);

  session.decorate(slot, "bat");
  draw();
  expect(shownIn(stickers)).toEqual([[batPicture, [1.5, 0, 0.5]], secondMark]);

  session.decorate(slot, "");
  draw();
  expect(shownIn(stickers)).toEqual([["mark", [1.5, 0, 0.5]], secondMark]);
});

it("leaving the map frees every sticker's picture, also one that was taken down", async () => {
  const freed: string[] = [];
  const stickers = await createWallStickers(
    twoSlots(),
    ["bat", "frog"],
    async (path) => {
      const texture = await loadImage(path);
      texture.addEventListener("dispose", () => freed.push(path));
      return texture;
    },
  );
  stickers.update((objectId) => (objectId === 7 ? "frog" : undefined));
  stickers.update((objectId) => (objectId === 8 ? "bat" : undefined));

  stickers.dispose();

  expect(freed.sort()).toEqual([batPicture, frogPicture]);
});
