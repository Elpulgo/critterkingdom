import { SaveError, decode, encode } from "./save";
import type { SaveGame } from "./save";

/**
 * Saves and loads texts by key. It knows nothing about the save format;
 * writeSave and readSave join it to encode and decode.
 */
export interface Store {
  /**
   * Returns the text saved under the key. Throws a SaveError with code
   * "not-found" when nothing is saved there. Never writes.
   */
  load(key: string): string;
  /** Keeps the text under the key, replacing any earlier one. */
  save(key: string, data: string): void;
}

/**
 * Keeps saves in memory only, so they are gone when the page closes. The
 * game can still be played with it when the browser blocks its storage.
 */
export class MemoryStore implements Store {
  private readonly saves = new Map<string, string>();

  load(key: string): string {
    checkKey(key);
    const data = this.saves.get(key);
    if (data === undefined) {
      throw new SaveError("not-found", `load "${key}": nothing is saved there`);
    }
    return data;
  }

  save(key: string, data: string): void {
    checkKey(key);
    this.saves.set(key, data);
  }
}

/**
 * Throws a SaveError with code "invalid-key" unless the key is made of a-z,
 * 0-9, "-" and "_". Every Store checks its keys with it.
 */
export function checkKey(key: string): void {
  if (!/^[a-z0-9_-]+$/.test(key)) {
    throw new SaveError("invalid-key", `invalid save key "${key}"`);
  }
}

/** Encodes the save at the current version and keeps it under the key. */
export function writeSave(
  store: Store,
  key: string,
  save: Omit<SaveGame, "version">,
): void {
  store.save(key, encode(save));
}

/**
 * Loads and decodes the save under the key, migrating an older version.
 * Throws what the store's load and decode throw: a SaveError with code
 * "not-found", "corrupt" or "newer-version", or the store's own failure.
 * Never changes the stored text.
 */
export function readSave(store: Store, key: string): SaveGame {
  return decode(store.load(key));
}
