import type { Scene, Texture } from "three";
import type { AssetLoader } from "../assets/loader";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import {
  createItemSprites,
  type ItemSprites,
} from "../render/world/itemSprites";
import { createMapScene } from "../render/world/mapScene";
import { createWildModels, type WildModels } from "../render/world/wildModels";
import type { Drop } from "../rules/combat/drops";
import type { TimeOfDay } from "../rules/critter/species";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { villagersWithDialogue } from "./talkContent";

/** One map with everything that is drawn on it. */
export interface Stage {
  readonly map: GameMap;
  /** The world of the map, with the models and the item sprites in it. */
  readonly scene: Scene;
  /**
   * Everybody on the map, in the order that createActors has them: the fox, then
   * the villagers in the order of the map.
   */
  readonly models: readonly CharacterModel[];
  readonly itemSprites: ItemSprites;
  /** Shows no wild critters until it is told of them. */
  readonly wildModels: WildModels;
  /**
   * Shows the companion, which is a wild critter too. Apart from wildModels,
   * because the two count their ids on their own.
   */
  readonly companionModels: WildModels;
  /** Shows the map by day or by night; it starts by day. */
  setTimeOfDay(time: TimeOfDay): void;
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
 * Loads the map with this name and builds what it is drawn with, with pictures
 * for what the pots can leave. Rejects when a file cannot be loaded and, naming
 * the villager, when the map has one without a model. A villager without a
 * dialogue and a prop without a model only give a warning in the console.
 */
export async function loadStage(
  loader: AssetLoader<Texture, unknown>,
  mapName: string,
  itemCatalog: ItemCatalog,
  potDrops: readonly Drop[],
): Promise<Stage> {
  const map = parseMap((await loader.loadMap(mapName)).map);
  const villagers = map.npcs.map(({ id }) => describeCharacter("villager", id));
  const [rig, itemSprites, sparkle, heart] = await Promise.all([
    loader.loadJson("data/rigs/fox.json"),
    createItemSprites(map, itemCatalog, loader.loadImage, potDrops),
    loader.loadImage("sprites/effects/hit_spark.png"),
    loader.loadImage("sprites/emotes/heart.png"),
  ]);

  const models = [
    createCharacterModel(describeCharacter("playable", "fox"), { rig }),
    ...villagers.map((villager) => createCharacterModel(villager)),
  ];
  const mapScene = createMapScene(map);
  const { scene, unknown } = mapScene;
  models.forEach(({ object }) => scene.add(object));
  scene.add(itemSprites.object);
  const wildModels = createWildModels(scene, { sparkle, heart });
  const companionModels = createWildModels(scene, { sparkle, heart });

  warnAboutSilentVillagers(loader, map);
  if (unknown.length > 0) {
    console.warn(`Props without a model are not shown: ${unknown.join(", ")}`);
  }

  return {
    map,
    scene,
    models,
    itemSprites,
    wildModels,
    companionModels,
    setTimeOfDay: mapScene.setTimeOfDay,
    showPots: (stands) => mapScene.showPots(stands),
    dispose() {
      models.forEach((model) => model.dispose());
      itemSprites.dispose();
      wildModels.dispose();
      companionModels.dispose();
      mapScene.dispose();
    },
  };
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
