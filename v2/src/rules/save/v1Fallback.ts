import { SaveError } from "./save";
import { SETTINGS_KEY } from "./settings";
import type { Store } from "./store";

/**
 * The newest formats v1 writes. A later one of v1's would not mean what v2's
 * version with the same number means, so v2 must not read it.
 */
const V1_SAVE_VERSION = 2;
const V1_SETTINGS_VERSION = 1;

/**
 * Reads what v1 saved under a key as long as v2 has nothing there. Whatever
 * is under the key in v2's store wins, also when it is unreadable. Writes go
 * to v2's store only, so v1's saves are never changed.
 */
export function withV1Fallback(
  store: Store,
  v1Store: Pick<Store, "load">,
): Store {
  return {
    load(key) {
      try {
        return store.load(key);
      } catch (error) {
        if (error instanceof SaveError && error.code === "not-found") {
          return loadV1(v1Store, key);
        }
        throw error;
      }
    },
    save(key, data) {
      store.save(key, data);
    },
  };
}

function loadV1(v1Store: Pick<Store, "load">, key: string): string {
  const text = v1Store.load(key);
  const newest = key === SETTINGS_KEY ? V1_SETTINGS_VERSION : V1_SAVE_VERSION;
  if (versionOf(text) > newest) {
    throw new SaveError(
      "not-found",
      `load "${key}": v1's data is in a format newer than version ${newest}`,
    );
  }
  return text;
}

/** The version in a stored text; 0 when there is none to read. */
function versionOf(text: string): number {
  try {
    const version: unknown = JSON.parse(text)?.version;
    return typeof version === "number" ? version : 0;
  } catch {
    // Not JSON: whoever reads the text reports it as corrupt.
    return 0;
  }
}
