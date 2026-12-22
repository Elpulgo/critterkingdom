import type { SaveGame } from "./save";
import { writeSave } from "./store";
import type { Store } from "./store";

/**
 * Writes a playthrough to one save slot, at most once per flush. The game
 * marks it dirty at each save point and flushes it once at the end of a tick,
 * so a burst of save points becomes one write.
 */
export interface Autosaver {
  /** Records a save point, so the next flush writes the game. */
  markDirty(): void;
  /**
   * Writes the game as it is now when a save point was marked since the last
   * successful write, and does nothing otherwise. When the write fails it
   * throws the store's error and stays dirty, so a later flush tries again.
   */
  flush(): void;
}

/**
 * Returns an autosaver that writes what capture returns to the key in the
 * store. Only a flush that writes calls capture.
 */
export function createAutosaver(
  store: Store,
  key: string,
  capture: () => Omit<SaveGame, "version">,
): Autosaver {
  let dirty = false;
  return {
    markDirty() {
      dirty = true;
    },
    flush() {
      if (!dirty) {
        return;
      }
      writeSave(store, key, capture());
      dirty = false;
    },
  };
}
