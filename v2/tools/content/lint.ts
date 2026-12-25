import { ROSTER } from "../../src/render/models/roster.ts";
import type { BossReward } from "../../src/rules/combat/bosses.ts";
import type { Drop } from "../../src/rules/combat/drops.ts";
import type { EnemyDef } from "../../src/rules/combat/enemies.ts";
import { WEAPONS } from "../../src/rules/combat/weapons.ts";
import type { Species } from "../../src/rules/critter/species.ts";
import type { Dialogue } from "../../src/rules/dialogue/dialogue.ts";
import { BOSS_KINDS, bossFeetBox } from "../../src/rules/entity/boss.ts";
import type { Vec } from "../../src/rules/geom/geom.ts";
import type { Lang } from "../../src/rules/i18n/i18n.ts";
import type { Quest, Step } from "../../src/rules/quest/definition.ts";
import { type CellRange, cellRange } from "../../src/rules/world/collision.ts";
import type { GameMap } from "../../src/rules/world/tilemap.ts";
import type { Content } from "./readContent.ts";

/** The languages every text must have. */
const LANGS: readonly Lang[] = ["sv", "en"];

/**
 * What an enemy or a pot may drop that is not an item in the backpack catalog,
 * such as a heart that refills health on touch.
 */
const NON_INVENTORY_PICKUPS: ReadonlySet<string> = new Set(["heart"]);

/** How many snacks Snack Time shows, so the catalog must have that many. */
const SNACK_CHOICES = 3;

type Report = (problem: string) => void;

/**
 * Checks that the content only names things that exist and that every text is
 * in both languages. Returns one problem per broken reference, sorted. Each
 * starts with the logical path of the file that holds the reference, or of the
 * art folder for a villager that lacks a dialogue or a name.
 */
export function lint(content: Content): string[] {
  const problems: string[] = [];
  const reportFor =
    (path: string): Report =>
    (problem) =>
      problems.push(`${path}: ${problem}`);

  for (const { file, value } of content.quests.values()) {
    lintQuest(content, value, reportFor(file));
  }
  lintItems(content, reportFor(content.items.file));
  for (const species of content.critters.value) {
    lintSpecies(content, species, reportFor(content.critters.file));
  }
  for (const enemy of content.enemies.value) {
    lintEnemy(content, enemy, reportFor(content.enemies.file));
  }
  for (const drop of content.potDrops.value) {
    checkDrop(content, "pots", drop, reportFor(content.potDrops.file));
  }
  for (const [id, reward] of content.bossRewards.value) {
    lintBossReward(content, id, reward, reportFor(content.bossRewards.file));
  }
  for (const [name, { file, value }] of content.maps) {
    lintMap(content, name, value, reportFor(file));
  }
  for (const [name, { file, value }] of content.gameMaps) {
    lintWarps(content, name, value, reportFor(file));
    lintGround(name, value, reportFor(file));
  }
  for (const id of content.villagers) {
    lintArtFolder(content, id, reportFor(`sprites/npcs/${id}`));
  }
  lintStrings(content, reportFor);
  for (const [npc, { file, value }] of content.dialogues) {
    lintDialogue(content, npc, value, reportFor(file));
  }
  return problems.sort();
}

function lintQuest(content: Content, quest: Quest, report: Report): void {
  const where = `quest ${quest.id}`;
  for (const lang of LANGS) {
    if (!quest.title[lang]) {
      report(`${where}: title has no ${lang} text`);
    }
  }
  checkNpc(content, where, "giver", quest.giver, report);
  if (quest.reward.item) {
    checkItem(content, where, "reward item", quest.reward.item, report);
  }
  quest.steps.forEach((step, index) => {
    lintStep(content, step, `${where} step ${index} (${step.type})`, report);
  });
}

function lintStep(
  content: Content,
  step: Step,
  where: string,
  report: Report,
): void {
  switch (step.type) {
    case "talk":
      checkNpc(content, where, "npc", step.npc, report);
      if (step.companion && !isSpecies(content, step.companion)) {
        report(
          `${where}: companion "${step.companion}" is not a known species`,
        );
      }
      break;
    case "deliver":
      checkNpc(content, where, "npc", step.npc, report);
      checkItem(content, where, "item", step.item, report);
      break;
    case "collect":
      checkItem(content, where, "item", step.item, report);
      break;
    case "befriend":
      if (!isSpecies(content, step.critter)) {
        report(`${where}: critter "${step.critter}" is not a known species`);
      }
      break;
    case "defeat":
      if (!content.enemies.value.some(({ id }) => id === step.enemy)) {
        report(`${where}: enemy "${step.enemy}" is not a known enemy`);
      }
      break;
    case "goto":
      // As in v1, a target is a map name for now. When areas or triggers can
      // be targets too, widen this rule instead of dropping it.
      if (!content.maps.has(step.target)) {
        report(`${where}: target "${step.target}" is not an embedded map`);
      }
      break;
  }
}

/** Checks the number of snacks, and the images of pickups and hats. */
function lintItems(content: Content, report: Report): void {
  const catalog = content.items.value;
  const snacks = catalog.items().filter((item) => item.snack).length;
  if (snacks < SNACK_CHOICES) {
    report(
      `item catalog: ${snacks} snacks, want at least ${SNACK_CHOICES} for Snack Time`,
    );
  }
  for (const [id, pickup] of catalog.pickups()) {
    const image = `sprites/ui/${pickup}.png`;
    if (!content.files.has(image)) {
      report(`item ${id}: pickup "${pickup}" has no image ${image}`);
    }
  }
  for (const { id } of catalog.hats()) {
    const image = `sprites/hats/${id}.png`;
    if (!content.files.has(image)) {
      report(`item ${id}: no hat image ${image}`);
    }
  }
}

function lintSpecies(content: Content, species: Species, report: Report): void {
  const where = `species ${species.id}`;
  const sticker = `sprites/stickers/${species.id}.png`;
  if (!content.files.has(sticker)) {
    report(`${where}: no sticker image ${sticker}`);
  }
  const liked = content.items.value.item(species.likes);
  if (!liked) {
    report(`${where}: likes "${species.likes}" is not in the item catalog`);
  } else if (!liked.snack) {
    report(`${where}: likes "${species.likes}" is not a snack`);
  }
  const habitatKey = `habitat.${species.habitat}`;
  for (const lang of LANGS) {
    if (!species.name[lang]) {
      report(`${where}: name has no ${lang} text`);
    }
    if (!species.fact[lang]) {
      report(`${where}: fact has no ${lang} text`);
    }
    if (!hasText(content, lang, habitatKey)) {
      report(
        `${where}: habitat "${species.habitat}" has no ${lang} string ${habitatKey}`,
      );
    }
  }
  // A habitat without a text in any language is most likely misspelled, which
  // the loop above reports already.
  const isNamed = LANGS.some((lang) => hasText(content, lang, habitatKey));
  if (isNamed && !content.spawnHabitats.has(species.habitat)) {
    report(`${where}: no map has a spawn zone of habitat "${species.habitat}"`);
  }
}

function lintEnemy(content: Content, enemy: EnemyDef, report: Report): void {
  const where = `enemy ${enemy.id}`;
  for (const drop of enemy.drops) {
    checkDrop(content, where, drop, report);
  }
  for (const lang of LANGS) {
    if (!enemy.name[lang]) {
      report(`${where}: name has no ${lang} text`);
    }
  }
}

function lintBossReward(
  content: Content,
  id: string,
  reward: BossReward,
  report: Report,
): void {
  const where = `boss ${id}`;
  if (!BOSS_KINDS.has(id)) {
    report(`${where}: is not a boss of the game`);
  }
  for (const item of reward.items) {
    checkItem(content, where, "reward item", item, report);
  }
  const weapons: readonly string[] = WEAPONS;
  if (reward.weapon && !weapons.includes(reward.weapon)) {
    report(`${where}: weapon "${reward.weapon}" is not a known weapon`);
  }
}

/** Checks that the game can draw each placed villager and show it talking. */
function lintMap(
  content: Content,
  name: string,
  npcs: readonly string[],
  report: Report,
): void {
  for (const id of npcs) {
    if (!isKnownNpc(content, id)) {
      report(`map ${name}: npc "${id}" ${notKnownNpc(id)}`);
    }
    if (!content.villagers.includes(id)) {
      report(`map ${name}: npc "${id}" has no art folder sprites/npcs/${id}`);
    }
    if (!ROSTER.villager.some((villager) => villager.id === id)) {
      report(`map ${name}: npc "${id}" has no model`);
    }
  }
}

/** Checks that every warp leads to a map and a spawn that exist. */
function lintWarps(
  content: Content,
  name: string,
  map: GameMap,
  report: Report,
): void {
  for (const { targetMap, targetSpawn } of map.warps) {
    const where = `map ${name}: warp to ${targetMap}/${targetSpawn}`;
    const target = content.gameMaps.get(targetMap)?.value;
    if (!target) {
      report(`${where}: there is no map "${targetMap}"`);
    } else if (!target.spawn(targetSpawn)) {
      report(`${where}: the map has no spawn "${targetSpawn}"`);
    }
  }
}

/**
 * Checks that whoever starts on the map stands on open ground: a spawn, a
 * villager and an enemy with the point under its feet, and a boss, which is
 * wider than a cell, with all of the box it collides with.
 */
function lintGround(name: string, map: GameMap, report: Report): void {
  const check = (who: string, cells: CellRange) => {
    const cell = firstClosedCell(map, cells);
    if (cell) {
      report(
        `map ${name}: ${who} stands on cell ${cell}, which is solid or outside the map`,
      );
    }
  };
  for (const spawn of map.spawns) {
    check(`spawn "${spawn.name}"`, cellUnder(spawn.pos));
  }
  for (const { id, pos } of map.npcs) {
    check(`npc "${id}"`, cellUnder(pos));
  }
  for (const { objectId, enemyId, pos } of map.enemies) {
    check(`enemy "${enemyId}" (object ${objectId})`, cellUnder(pos));
  }
  for (const { objectId, bossId, pos } of map.bosses) {
    // src/app/stage.test.ts checks that every boss on a map has a kind.
    const kind = BOSS_KINDS.get(bossId);
    if (kind) {
      const cells = cellRange(bossFeetBox(kind, pos));
      check(`boss "${bossId}" (object ${objectId})`, cells);
    }
  }
}

/** The one cell that holds pos. */
function cellUnder(pos: Vec): CellRange {
  const col = Math.floor(pos.x);
  const row = Math.floor(pos.y);
  return { minCol: col, minRow: row, maxCol: col, maxRow: row };
}

/** The first of the cells that nobody can stand on, as "col,row". */
function firstClosedCell(
  { collision }: GameMap,
  { minCol, minRow, maxCol, maxRow }: CellRange,
): string | undefined {
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (!collision.open(col, row)) {
        return `${col},${row}`;
      }
    }
  }
  return undefined;
}

/** Checks a villager with art; lintMap already checks one that a map places. */
function lintArtFolder(content: Content, id: string, report: Report): void {
  if (!isKnownNpc(content, id) && !isPlaced(content, id)) {
    report(
      `villager ${id}: art folder sprites/npcs/${id} has no dialogue file or no ${npcNameKey(id)} in sv and en`,
    );
  }
}

/** Checks that every key has a text in both tables. */
function lintStrings(
  content: Content,
  reportFor: (path: string) => Report,
): void {
  for (const { file, value: table } of content.strings.values()) {
    const report = reportFor(file);
    for (const [key, text] of table) {
      if (!text) {
        report(`key "${key}" has empty text`);
      }
    }
    for (const other of content.strings.values()) {
      for (const key of other.value.keys()) {
        if (!table.has(key)) {
          report(`key "${key}" is missing, but ${other.file} has it`);
        }
      }
    }
  }
}

/** Checks the texts a conversation shows: the name, the lines, the choices. */
function lintDialogue(
  content: Content,
  npc: string,
  dialogue: Dialogue,
  report: Report,
): void {
  const shown = [...dialogue.nodes.values()].flatMap((node) => [
    ...node.lines,
    ...node.choices,
  ]);
  const keys = new Set([npcNameKey(npc), ...shown.map(({ text }) => text)]);
  for (const key of keys) {
    for (const lang of LANGS) {
      if (!hasText(content, lang, key)) {
        report(`dialogue ${npc}: key "${key}" has no ${lang} text`);
      }
    }
  }
}

function checkDrop(
  content: Content,
  where: string,
  { item }: Drop,
  report: Report,
): void {
  if (!content.items.value.item(item) && !NON_INVENTORY_PICKUPS.has(item)) {
    report(
      `${where}: drop "${item}" is neither in the item catalog nor a non-inventory pickup`,
    );
  }
}

function checkItem(
  content: Content,
  where: string,
  field: string,
  id: string,
  report: Report,
): void {
  if (!content.items.value.item(id)) {
    report(`${where}: ${field} "${id}" is not in the item catalog`);
  }
}

/** Checks that the villager is known and that a map places them. */
function checkNpc(
  content: Content,
  where: string,
  field: string,
  id: string,
  report: Report,
): void {
  if (!isKnownNpc(content, id)) {
    report(`${where}: ${field} "${id}" ${notKnownNpc(id)}`);
  } else if (!isPlaced(content, id)) {
    report(`${where}: ${field} "${id}" is not placed on any map`);
  }
}

/**
 * Whether the game can show the villager talking: there is a dialogue file and
 * a name in every language.
 */
function isKnownNpc(content: Content, id: string): boolean {
  return (
    content.dialogues.has(id) &&
    LANGS.every((lang) => hasText(content, lang, npcNameKey(id)))
  );
}

function notKnownNpc(id: string): string {
  return `is not a known NPC (needs a dialogue file and ${npcNameKey(id)} in sv and en)`;
}

function isPlaced(content: Content, id: string): boolean {
  return [...content.maps.values()].some(({ value }) => value.includes(id));
}

function isSpecies(content: Content, id: string): boolean {
  return content.critters.value.some((species) => species.id === id);
}

function hasText(content: Content, lang: Lang, key: string): boolean {
  return Boolean(content.strings.get(lang)?.value.get(key));
}

/** The string table key of a villager's name. */
function npcNameKey(id: string): string {
  return `npc.${id}.name`;
}
