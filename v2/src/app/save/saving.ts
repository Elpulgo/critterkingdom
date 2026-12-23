import { Vec } from "../../rules/geom/geom";
import { createAutosaver } from "../../rules/save/autosave";
import { keepBroken, loadPlaythrough } from "../../rules/save/playthrough";
import type { Progress } from "../../rules/save/save";
import { readSettings } from "../../rules/save/settings";
import { slotKey } from "../../rules/save/slots";
import type { Store } from "../../rules/save/store";
import type { SessionState } from "../../rules/session/state";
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
  /**
   * The session in the save that was loaded, for restoreSession. Undefined when
   * there was none, and once it is discarded.
   */
  readonly session: Progress["session"];
  /**
   * Call it when the loaded session cannot be restored, before a new one is
   * played. Keeps a copy of the slot's save, and logs why. When the copy fails,
   * the slot is never written again. Does nothing when there is no session.
   */
  discardSession(why: unknown): void;
  /** Records a save point, so the next flush writes the game. */
  markDirty(): void;
  /**
   * Call it at the end of every tick, with where the critter is and how the
   * session stands then. Writes the game when there was a save point since the
   * last successful write. What the loaded session has besides the given one is
   * written back as it was, and so is all of it when none is given.
   */
  flush(place: Place, session?: SessionState): void;
  /**
   * Writes the game at once, as when the page may be about to close. It takes
   * what flush does.
   */
  saveNow(place: Place, session?: SessionState): void;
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
 * game starts. The critter and preset in the slot are written back as they were,
 * and so is what v2 does not know of its session. A slot whose save could be
 * lost by writing to it is never written.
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
  const playthrough = loadPlaythrough(store, key);
  const { critter, preset, progress, problem } = playthrough;
  let { autosave } = playthrough;
  let loadedSession = progress?.session;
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

  /** Where the critter is, and the session, at the flush under way. */
  let now: { readonly place: Place; readonly session?: SessionState };
  const autosaver = createAutosaver(askingStore, key, () => ({
    critter,
    preset,
    progress: {
      map: now.place.map,
      x: now.place.position.x,
      y: now.place.position.y,
      session: now.session
        ? { ...loadedSession, ...now.session }
        : loadedSession,
    },
  }));

  /** True from a failed write until one succeeds, to log it only once. */
  let failing = false;
  function flush(place: Place, session?: SessionState) {
    if (!autosave) {
      return;
    }
    now = { place, session };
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
    get session() {
      return loadedSession;
    },
    discardSession(why) {
      if (loadedSession === undefined) {
        return;
      }
      loadedSession = undefined;
      const kept = keepBroken(store, key, why);
      autosave = kept.autosave;
      log(kept.problem);
    },
    markDirty: () => autosaver.markDirty(),
    flush,
    saveNow(place, session) {
      autosaver.markDirty();
      flush(place, session);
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
