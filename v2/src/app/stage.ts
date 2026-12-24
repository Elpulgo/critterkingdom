import type { Scene, Texture } from "three";
import type { AssetLoader, ProgressCallback } from "../assets/loader";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import { createEffectLayer, type EffectLayer } from "../render/world/effects";
import {
  createItemSprites,
  type ItemSprites,
} from "../render/world/itemSprites";
import { createMapScene, type MapScene } from "../render/world/mapScene";
import { createPieceView, type PieceView } from "../render/world/pieceView";
import { createWildModels, type WildModels } from "../render/world/wildModels";
import type { Drop } from "../rules/combat/drops";
import type { EnemyDef } from "../rules/combat/enemies";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { type BossModels, createBossModels } from "./bossModels";
import { createEnemyModels, type EnemyModels } from "./enemyModels";
import { villagersWithDialogue } from "./talkContent";

/** One map with everything that is drawn on it. */
export interface Stage {
  readonly map: GameMap;
  /**
   * The world of the map, with the models, the item sprites, the puzzle pieces
   * and the gates in it.
   */
  readonly scene: Scene;
  /**
   * Everybody on the map, in the order that createActors has them: the fox, then
   * the villagers in the order of the map. The enemies and the bosses are apart.
   */
  readonly models: readonly CharacterModel[];
  /** The enemies, all hidden until the first update. */
  readonly enemies: EnemyModels;
  /** The bosses, all hidden until the first update. */
  readonly bosses: BossModels;
  readonly itemSprites: ItemSprites;
  /** The effects of the fight, of which none show until the first update. */
  readonly effects: EffectLayer;
  /** Shows no wild critters until it is told of them. */
  readonly wildModels: WildModels;
  /**
   * Shows the companion, which is a wild critter too. Apart from wildModels,
   * because the two count their ids on their own.
   */
  readonly companionModels: WildModels;
  /** The gates and the puzzle pieces of the map, but not its pots. */
  readonly pieceView: PieceView;
  /** Shows the map by day or by night, as MapScene has it; it starts by day. */
  readonly setTimeOfDay: MapScene["setTimeOfDay"];
  /** Turns the lights of a dark map on and off, as MapScene has it. */
  readonly setLights: MapScene["setLights"];
  /** Shows exactly the pots that stand, as MapScene has it. */
  readonly showPots: MapScene["showPots"];
  /**
   * Frees what all of it holds on the GPU. Call it when leaving the map, after
   * the last time it is drawn.
   */
  dispose(): void;
}

/**
 * Loads the map with this name and builds what it is drawn with, with pictures
 * for what the pots can leave and what its enemies, by their definitions, can
 * drop. Rejects when a file cannot be loaded and, naming the character, when the
 * map has a villager, an enemy or a boss without a model. A villager without a
 * dialogue and a prop without a model only give a warning in the console. Progress
 * covers the map and its music, not the models and the pictures.
 */
export async function loadStage(
  loader: AssetLoader<Texture, unknown>,
  mapName: string,
  itemCatalog: ItemCatalog,
  potDrops: readonly Drop[],
  definitions: readonly EnemyDef[],
  onProgress?: ProgressCallback,
): Promise<Stage> {
  const map = parseMap((await loader.loadMap(mapName, onProgress)).map);
  const villagers = map.npcs.map(({ id }) => describeCharacter("villager", id));
  const [rig, itemSprites, effects, ...pictures] = await Promise.all([
    loader.loadJson("data/rigs/fox.json"),
    createItemSprites(
      map,
      itemCatalog,
      loader.loadImage,
      potDrops,
      definitions,
    ),
    createEffectLayer(loader.loadImage, map),
    ...[
      "effects/hit_spark",
      "emotes/heart",
      "emotes/sweat",
      "emotes/zzz",
      "effects/flower_burst",
    ].map((name) => loader.loadImage(`sprites/${name}.png`)),
  ]);
  const [sparkle, heart, sweat, sleep, flowerBurst] = pictures;

  const models = [
    createCharacterModel(describeCharacter("playable", "fox"), { rig }),
    ...villagers.map((villager) => createCharacterModel(villager)),
  ];
  const enemies = createEnemyModels(map);
  const bosses = createBossModels(map, { sweat, sleep, flowerBurst });
  const pieceView = createPieceView(map);
  const mapScene = createMapScene(map);
  const { scene, unknown, setTimeOfDay, setLights, showPots } = mapScene;
  models.forEach(({ object }) => scene.add(object));
  scene.add(
    enemies.object,
    bosses.object,
    itemSprites.object,
    effects.object,
    pieceView.object,
  );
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
    enemies,
    bosses,
    itemSprites,
    effects,
    wildModels,
    companionModels,
    pieceView,
    setTimeOfDay,
    setLights,
    showPots,
    dispose() {
      models.forEach((model) => model.dispose());
      enemies.dispose();
      bosses.dispose();
      itemSprites.dispose();
      effects.dispose();
      wildModels.dispose();
      companionModels.dispose();
      pieceView.dispose();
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
