import { AssetError } from "../assets/assetError";
import type { AssetLoader } from "../assets/loader";
import { Fields } from "../rules/content/fields";
import { type Dialogue, parseDialogue } from "../rules/dialogue/dialogue";
import { Catalog, type Lang, parseTable } from "../rules/i18n/i18n";
import { parseQuest, type Quest } from "../rules/quest/definition";

/** What the villagers on a map need to talk with the player. */
export interface TalkContent {
  /** The game's texts in every language. */
  readonly catalog: Catalog;
  /** By villager id; a villager who has nothing to say is not in it. */
  readonly dialogues: ReadonlyMap<string, Dialogue>;
  /** The quests that the dialogues ask about or start, each once. */
  readonly quests: readonly Quest[];
  /** Says for each villager without a dialogue file that it has none. */
  readonly warnings: readonly string[];
}

/**
 * Loads the string tables, the dialogues of the given villagers and the quests
 * that those name. The catalog starts in lang. A villager without a dialogue
 * file only gives a warning. Rejects, in production too, when a file cannot be
 * loaded or is broken, and when a dialogue names a quest without a file.
 */
export async function loadTalkContent(
  loader: AssetLoader<unknown, unknown>,
  npcIds: readonly string[],
  lang: Lang,
): Promise<TalkContent> {
  const [catalog, { dialogues, warnings }] = await Promise.all([
    loadCatalog(loader, lang),
    loadDialogues(loader, npcIds),
  ]);
  const questIds = new Set([...dialogues.values()].flatMap(questsNamedIn));
  const quests = await Promise.all(
    [...questIds].map(async (id) =>
      parseQuest(await loader.loadJson(`data/quests/${id}.json`)),
    ),
  );
  return { catalog, dialogues, quests, warnings };
}

/**
 * Loads every quest of the game, in path order, whichever map its villagers
 * are on. Rejects, in production too, when a file cannot be loaded or is
 * broken.
 */
export async function loadQuests(
  loader: AssetLoader<unknown, unknown>,
): Promise<Quest[]> {
  return Promise.all(
    loader
      .list("data/quests")
      .map(async (path) => parseQuest(await loader.loadJson(path))),
  );
}

/**
 * The ids of all villagers with a dialogue file, whichever map they are on, in
 * path order. Requests nothing; loadTalkContent loads what they say.
 */
export function villagersWithDialogue(
  loader: AssetLoader<unknown, unknown>,
): string[] {
  const folder = "data/dialogue";
  return loader
    .list(folder)
    .map((path) => path.slice(`${folder}/`.length, -".json".length));
}

/** Loads the string table of every language. The catalog starts in current. */
export async function loadCatalog(
  loader: AssetLoader<unknown, unknown>,
  current: Lang,
): Promise<Catalog> {
  const langs: readonly Lang[] = ["sv", "en"];
  const tables = await Promise.all(
    langs.map(
      async (lang) =>
        [
          lang,
          parseTable(await loader.loadJson(`data/strings/${lang}.json`)),
        ] as const,
    ),
  );
  return new Catalog(new Map(tables), current);
}

async function loadDialogues(
  loader: AssetLoader<unknown, unknown>,
  npcIds: readonly string[],
): Promise<Pick<TalkContent, "dialogues" | "warnings">> {
  const dialogues = new Map<string, Dialogue>();
  const warnings: string[] = [];
  const files = await Promise.all(npcIds.map((id) => loadDialogue(loader, id)));
  files.forEach((file, i) => {
    if (file instanceof AssetError) {
      warnings.push(
        `villager "${npcIds[i]}" has nothing to say: ${file.message}`,
      );
    } else {
      dialogues.set(npcIds[i], file);
    }
  });
  return { dialogues, warnings };
}

/** Gives the loader's error for a villager without a dialogue file. */
async function loadDialogue(
  loader: AssetLoader<unknown, unknown>,
  npcId: string,
): Promise<Dialogue | AssetError> {
  let json: unknown;
  try {
    json = await loader.loadJson(`data/dialogue/${npcId}.json`);
  } catch (error) {
    // Without a URL the file does not exist; with one, loading it went wrong.
    if (error instanceof AssetError && error.url === undefined) {
      return error;
    }
    throw error;
  }
  return parseDialogue(json);
}

/** The ids in the dialogue's quest conditions and startQuest actions. */
function questsNamedIn({ npc, nodes }: Dialogue): string[] {
  const owner = `dialogue "${npc}"`;
  return [...nodes.values()]
    .flatMap((node) => [
      ...node.if.map((condition) => new Fields(condition, owner).text("quest")),
      ...node.choices
        .flatMap((choice) => choice.do)
        .map((action) => new Fields(action, owner).text("startQuest")),
    ])
    .filter((id) => id !== "");
}
