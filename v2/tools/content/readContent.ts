import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import {
  type Character,
  parseCharacter,
} from "../../src/rules/anim/character.ts";
import { type Layout, parseLayout } from "../../src/rules/anim/layout.ts";
import {
  type BossReward,
  parseBossRewards,
} from "../../src/rules/combat/bosses.ts";
import { type Drop, parsePotDrops } from "../../src/rules/combat/drops.ts";
import { type EnemyDef, parseEnemies } from "../../src/rules/combat/enemies.ts";
import { Fields } from "../../src/rules/content/fields.ts";
import { parseSpecies, type Species } from "../../src/rules/critter/species.ts";
import {
  type Dialogue,
  parseDialogue,
} from "../../src/rules/dialogue/dialogue.ts";
import {
  type Lang,
  parseTable,
  type StringTable,
} from "../../src/rules/i18n/i18n.ts";
import {
  type Catalog,
  parseCatalog,
} from "../../src/rules/inventory/catalog.ts";
import { type MapJson, mapNeeds } from "../../src/rules/mapNeeds.ts";
import { parseQuest, type Quest } from "../../src/rules/quest/definition.ts";
import { type GameMap, parseMap } from "../../src/rules/world/tilemap.ts";
import { listFiles } from "../assets/assetList.ts";

/** What a data file holds, with the file's logical path for messages. */
export interface FromFile<T> {
  /** The path relative to the assets folder, such as "data/items.json". */
  readonly file: string;
  readonly value: T;
}

/**
 * The content of an assets folder, as readContent reads it. Every call gives
 * new maps and sets, so a test can break a reference in its own copy.
 */
export interface Content {
  /** By quest id. */
  quests: Map<string, FromFile<Quest>>;
  /** By the id of the villager who speaks. */
  dialogues: Map<string, FromFile<Dialogue>>;
  strings: Map<Lang, FromFile<StringTable>>;
  items: FromFile<Catalog>;
  critters: FromFile<Species[]>;
  enemies: FromFile<EnemyDef[]>;
  potDrops: FromFile<Drop[]>;
  /** What each boss gives, by boss id. */
  bossRewards: FromFile<Map<string, BossReward>>;
  /** By the rig's file name without ".json", such as "fox". */
  rigs: Map<string, FromFile<Character>>;
  /** The ids of the villagers placed on each map, by map name. */
  maps: Map<string, FromFile<string[]>>;
  /** Each map as the game's rules see it, by map name. */
  gameMaps: Map<string, FromFile<GameMap>>;
  /** The habitats that at least one map has a spawn zone of. */
  spawnHabitats: Set<string>;
  /** The id of every villager with an art folder in sprites/npcs/. */
  villagers: string[];
  /** The logical path of every file under the folder, of any type. */
  files: Set<string>;
  /** The logical paths of the files whose content was read and checked. */
  filesRead: Set<string>;
}

/**
 * Reads and checks every data file, map and part sheet under assetsDir. Throws
 * on the first file that is missing or broken, with a message that starts with
 * the file's logical path. References between the files are not checked, apart
 * from a rig's part sheet and a part sheet's images.
 */
export function readContent(assetsDir: string): Content {
  const files = new Set(listFiles(assetsDir));
  const filesRead = new Set<string>();

  function read<T>(file: string, parse: (json: unknown) => T): FromFile<T> {
    try {
      const json: unknown = JSON.parse(
        readFileSync(join(assetsDir, file), "utf8"),
      );
      const value = parse(json);
      filesRead.add(file);
      return { file, value };
    } catch (error) {
      const problem = error instanceof Error ? error.message : String(error);
      throw new Error(`${file}: ${problem}`, { cause: error });
    }
  }

  /** Reads each file whose logical path matches the pattern, in path order. */
  function readAll<T>(
    pattern: RegExp,
    parse: (json: unknown, file: string) => T,
  ): FromFile<T>[] {
    return [...files]
      .filter((file) => pattern.test(file))
      .map((file) => read(file, (json) => parse(json, file)));
  }

  const partSheets = new Map<string, Layout>();
  readAll(/^sprites\/[^/]+\/[^/]+\/[^/]+\.json$/, (json, file) => {
    const layout = parseLayout(json);
    checkPartImages(layout, posix.dirname(file), files);
    partSheets.set(file, layout);
  });

  const maps = readAll(/^maps\/[^/]+\.tmj$/, (json) => ({
    villagers: mapNeeds(json as MapJson).npcs,
    gameMap: parseMap(json),
  }));

  return {
    quests: byId(
      "quest",
      readAll(/^data\/quests\/[^/]+\.json$/, parseQuest),
      (quest) => quest.id,
    ),
    dialogues: byId(
      "npc",
      readAll(/^data\/dialogue\/[^/]+\.json$/, parseDialogue),
      (dialogue) => dialogue.npc,
    ),
    strings: new Map([
      ["sv", read("data/strings/sv.json", parseTable)],
      ["en", read("data/strings/en.json", parseTable)],
    ]),
    items: read("data/items.json", parseCatalog),
    critters: read("critters.json", parseSpecies),
    enemies: read("data/enemies.json", parseEnemies),
    potDrops: read("data/pots.json", parsePotDrops),
    bossRewards: read("data/bosses.json", parseBossRewards),
    rigs: byFileName(
      readAll(/^data\/rigs\/[^/]+\.json$/, (json) =>
        parseRig(json, partSheets),
      ),
    ),
    maps: byFileName(
      maps.map(({ file, value }) => ({ file, value: value.villagers })),
    ),
    gameMaps: byFileName(
      maps.map(({ file, value }) => ({ file, value: value.gameMap })),
    ),
    spawnHabitats: new Set(
      maps.flatMap(({ value }) =>
        value.gameMap.spawnZones.map(({ habitat }) => habitat),
      ),
    ),
    villagers: villagerFolders(files),
    files,
    filesRead,
  };
}

/** Throws when the sheet names a part image that is not in its folder. */
function checkPartImages(
  layout: Layout,
  folder: string,
  files: ReadonlySet<string>,
): void {
  for (const view of layout.views.values()) {
    for (const { name, image } of view.parts) {
      const file = `${folder}/${image}`;
      if (!files.has(file)) {
        throw new Error(
          `${view.name} view part "${name}" has no image ${file}`,
        );
      }
    }
  }
}

/** Reads a rig with the part sheet its sprite names, by the sheet's path. */
function parseRig(
  json: unknown,
  partSheets: ReadonlyMap<string, Layout>,
): Character {
  const sprite = new Fields(json, "character data").text("sprite");
  if (!sprite) {
    throw new Error("character data names no sprite");
  }
  const sheet = `sprites/${sprite}/${posix.basename(sprite)}.json`;
  const layout = partSheets.get(sheet);
  if (!layout) {
    throw new Error(`sprite "${sprite}" has no part sheet ${sheet}`);
  }
  return parseCharacter(layout, json);
}

function villagerFolders(files: ReadonlySet<string>): string[] {
  const ids = [...files]
    .map((file) => /^sprites\/npcs\/([^/]+)\//.exec(file)?.[1])
    .filter((id) => id !== undefined);
  return [...new Set(ids)];
}

/** The records by id. Throws, naming both files, when two have the same id. */
function byId<T>(
  kind: string,
  records: readonly FromFile<T>[],
  idOf: (value: T) => string,
): Map<string, FromFile<T>> {
  const found = new Map<string, FromFile<T>>();
  for (const record of records) {
    const id = idOf(record.value);
    const first = found.get(id);
    if (first) {
      throw new Error(
        `${record.file}: ${kind} "${id}": duplicate id, also in ${first.file}`,
      );
    }
    found.set(id, record);
  }
  return found;
}

/** The records by the name of their file, without folder and extension. */
function byFileName<T>(
  records: readonly FromFile<T>[],
): Map<string, FromFile<T>> {
  return new Map(
    records.map((record) => [posix.parse(record.file).name, record]),
  );
}
