import { Vec } from "../../rules/geom/geom";
import { createAutosaver } from "../../rules/save/autosave";
import { loadPlaythrough } from "../../rules/save/playthrough";
import type { Progress } from "../../rules/save/save";
import { readSettings } from "../../rules/save/settings";
import { slotKey } from "../../rules/save/slots";
import type { Store } from "../../rules/save/store";
import { DEFAULT_MAP } from "../settings";
import { type PersistenceManager, requestPersistence } from "./persist";

/** Where the critter is: on which map, and its feet position there in tiles. */
export interface Place {
  readonly map: string;
  readonly position: Vec;
}

/** Where the game starts; without a position, on the map's default spawn. */
export type Start = Pick<Place, "map"> & Partial<Pick<Place, "position">>;

/** Saves the game to the slot that is played. None of it ever throws. */
export interface Saving {
  readonly start: Start;
  /** Records a save point, so the next flush writes the game. */
  markDirty(): void;
  /**
   * Call it at the end of every tick, with where the critter is then. Writes
   * the game when there was a save point since the last successful write.
   */
  flush(place: Place): void;
  /** Writes the game at once, as when the page may be about to close. */
  saveNow(place: Place): void;
}

export interface SavingOptions {
  readonly store: Store;
  /** The map to open instead of the saved one, on its default spawn. */
  readonly mapOverride?: string;
  /**
   * The browser's navigator.storage, which is asked once to keep the saves,
   * after the first one is written.
   */
  readonly storageManager?: Partial<PersistenceManager>;
  readonly log?: (message: string) => void;
}

/**
 * Opens the save slot that was played last, or else slot 1, and says where the
 * game starts. The critter, preset and session in the slot are written back as
 * they were. A slot whose save could be lost by writing to it is never written.
 */
export function openSaving({
  store,
  mapOverride,
  storageManager,
  log = console.warn,
}: SavingOptions): Saving {
  const { settings, error } = readSettings(store);
  if (error !== undefined) {
    log(`device settings: ${error}; using the defaults`);
  }
  const key = slotKey(settings.lastSlot || 1);
  const { critter, preset, progress, autosave, problem } = loadPlaythrough(
    store,
    key,
  );
  if (problem !== undefined) {
    log(problem);
  }

  let askedToPersist = false;
  const askingStore: Store = {
    load: (key) => store.load(key),
    save(key, data) {
      store.save(key, data);
      if (!askedToPersist) {
        askedToPersist = true;
        void requestPersistence(storageManager);
      }
    },
  };

  /** Where the critter is at the flush under way. */
  let place: Place;
  const autosaver = createAutosaver(askingStore, key, () => ({
    critter,
    preset,
    progress: {
      map: place.map,
      x: place.position.x,
      y: place.position.y,
      session: progress?.session,
    },
  }));

  /** True from a failed write until one succeeds, to log it only once. */
  let failing = false;
  function flush(at: Place) {
    if (!autosave) {
      return;
    }
    place = at;
    try {
      autosaver.flush();
      failing = false;
    } catch (error) {
      if (!failing) {
        log(`autosave: ${error}; trying again every tick`);
      }
      failing = true;
    }
  }

  return {
    start: startOf(mapOverride, progress),
    markDirty: () => autosaver.markDirty(),
    flush,
    saveNow(at) {
      autosaver.markDirty();
      flush(at);
    },
  };
}

function startOf(mapOverride?: string, progress?: Progress): Start {
  if (mapOverride !== undefined) {
    return { map: mapOverride };
  }
  if (!progress) {
    return { map: DEFAULT_MAP };
  }
  return { map: progress.map, position: new Vec(progress.x, progress.y) };
}
