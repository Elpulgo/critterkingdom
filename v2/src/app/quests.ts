import type { AssetLoader } from "../assets/loader";
import { parseQuest, type Quest } from "../rules/quest/definition";

/**
 * Loads every quest of the game, in the order of their file names, as in v1. A
 * playthrough needs them all, also those that nobody on the map gives: a quest
 * that the session does not know is dropped from the save. Rejects, in
 * production too, when a file cannot be loaded or is broken.
 */
export async function loadQuests(
  loader: AssetLoader<unknown, unknown>,
): Promise<Quest[]> {
  const files = await Promise.all(
    loader.list("data/quests/").map((path) => loader.loadJson(path)),
  );
  return files.map(parseQuest);
}
