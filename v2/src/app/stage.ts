import type { Scene, Texture } from "three";
import type { AssetLoader } from "../assets/loader";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { describeCharacter, describePlayer } from "../render/models/roster";
import {
  createItemSprites,
  type ItemSprites,
} from "../render/world/itemSprites";
import { createMapScene } from "../render/world/mapScene";
import {
  createWallStickers,
  type WallStickers,
} from "../render/world/wallStickers";
import type { Drop } from "../rules/combat/drops";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Critter } from "../rules/save/save";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { villagersWithDialogue } from "./talkContent";

/** Where the drawings of the stickers are, each as <id>.png. */
const STICKER_FOLDER = "sprites/stickers";

/** One map with everything that is drawn on it. */
export interface Stage {
  readonly map: GameMap;
  /** The world of the map, with the models, the items and the stickers in it. */
  readonly scene: Scene;
  /**
   * Everybody on the map, in the order that createActors has them: the
   * player's critter, then the villagers in the order of the map.
   */
  readonly models: readonly CharacterModel[];
  readonly itemSprites: ItemSprites;
  readonly wallStickers: WallStickers;
  /**
   * Shows exactly the pots for whose object id stands is true. Returns whether a
   * pot went away, in which case the shadows must be drawn again.
   */
  showPots(stands: (objectId: number) => boolean): boolean;
  /**
   * Frees what all of it holds on the GPU. Call it when leaving the map, after
   * the last time it is drawn.
   */
  dispose(): void;
}

/**
 * Loads the map with this name and builds what it is drawn with, with the
 * player's critter and with pictures for what the pots can leave and for what can
 * hang on its wall slots. Rejects when a file cannot be loaded and, naming the
 * villager, when the map has one without a model. A villager without a dialogue
 * and a prop without a model only give a warning in the console.
 */
export async function loadStage(
  loader: AssetLoader<Texture, unknown>,
  mapName: string,
  critter: Critter,
  itemCatalog: ItemCatalog,
  potDrops: readonly Drop[],
): Promise<Stage> {
  const map = parseMap((await loader.loadMap(mapName)).map);
  const villagers = map.npcs.map(({ id }) => describeCharacter("villager", id));
  const { description, coat } = describePlayer(critter);
  const [rig, itemSprites, wallStickers] = await Promise.all([
    loader.loadJson(`data/rigs/${description.id}.json`),
    createItemSprites(map, itemCatalog, loader.loadImage, potDrops),
    createWallStickers(map, stickerIds(loader), loader.loadImage),
  ]);

  const models = [
    createCharacterModel(description, { rig, coat }),
    ...villagers.map((villager) => createCharacterModel(villager)),
  ];
  const mapScene = createMapScene(map);
  const { scene, unknown } = mapScene;
  models.forEach(({ object }) => scene.add(object));
  scene.add(itemSprites.object, wallStickers.object);

  warnAboutSilentVillagers(loader, map);
  if (unknown.length > 0) {
    console.warn(`Props without a model are not shown: ${unknown.join(", ")}`);
  }

  return {
    map,
    scene,
    models,
    itemSprites,
    wallStickers,
    showPots: (stands) => mapScene.showPots(stands),
    dispose() {
      models.forEach((model) => model.dispose());
      itemSprites.dispose();
      wallStickers.dispose();
      mapScene.dispose();
    },
  };
}

/** The ids of every sticker that has a drawing. */
export function stickerIds(loader: AssetLoader<unknown, unknown>): string[] {
  return loader
    .list(STICKER_FOLDER)
    .map((path) => path.slice(STICKER_FOLDER.length + 1, -".png".length));
}

/** Warns once for each villager on the map who has no dialogue file. */
function warnAboutSilentVillagers(
  loader: AssetLoader<unknown, unknown>,
  { npcs }: GameMap,
) {
  const talkers = new Set(villagersWithDialogue(loader));
  const silent = new Set(
    npcs.map(({ id }) => id).filter((id) => !talkers.has(id)),
  );
  silent.forEach((id) =>
    console.warn(
      `villager "${id}" has nothing to say: data/dialogue/${id}.json is not in the asset manifest`,
    ),
  );
}
