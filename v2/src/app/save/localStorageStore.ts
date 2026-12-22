import { SaveError } from "../../rules/save/save";
import { MemoryStore, checkKey } from "../../rules/save/store";
import type { Store } from "../../rules/save/store";
import { withV1Fallback } from "../../rules/save/v1Fallback";

/**
 * Put before every key in localStorage. It differs from v1's prefix, so the
 * two games never overwrite each other's saves.
 */
const KEY_PREFIX = "critterkingdom.v2.save.";

/** What v1 puts before its keys. v2 only reads them. */
const V1_KEY_PREFIX = "critterkingdom.save.";

/** The part of the browser's Storage that saves need. */
export type TextStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * Keeps each save under the prefix plus its key in a browser Storage such as
 * window.localStorage. Saving throws when the storage refuses the write, for
 * example because it is full.
 */
export function createLocalStorageStore(
  storage: TextStorage,
  prefix: string,
): Store {
  return {
    load(key) {
      checkKey(key);
      const data = storage.getItem(prefix + key);
      if (data === null) {
        throw new SaveError(
          "not-found",
          `load "${key}": nothing is saved there`,
        );
      }
      return data;
    },
    save(key, data) {
      checkKey(key);
      try {
        storage.setItem(prefix + key, data);
      } catch (error) {
        throw new Error(`save "${key}": ${error}`, { cause: error });
      }
    },
  };
}

/**
 * Opens the store the game saves to, which reads v1's save where v2 has none
 * yet. getStorage reads window.localStorage; when that throws or gives
 * nothing, as when the browser blocks storage in private browsing, the saves
 * are kept in memory until the page closes and log gets the reason. Never
 * throws.
 */
export function openStore(
  getStorage: () => TextStorage | null | undefined,
  log: (message: string) => void = console.warn,
): Store {
  try {
    const storage = getStorage();
    if (!storage) {
      throw new Error("the browser has no localStorage");
    }
    return withV1Fallback(
      createLocalStorageStore(storage, KEY_PREFIX),
      createLocalStorageStore(storage, V1_KEY_PREFIX),
    );
  } catch (error) {
    log(`${error}; saves are kept only until the page closes`);
    return new MemoryStore();
  }
}
