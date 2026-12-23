import { Vec } from "../../rules/geom/geom";
import type { Preset } from "../../rules/combat/enemies";
import { createAutosaver } from "../../rules/save/autosave";
import {
  type CheckSession,
  loadPlaythrough,
} from "../../rules/save/playthrough";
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

/** The state of a session, as the JSON object a save holds. */
type SavedSession = NonNullable<Progress["session"]>;

/** What the game starts from. */
export interface Start extends Pick<Place, "map"> {
  /** Absent to start on the map's default spawn. */
  readonly position?: Vec;
  /** The saved session to play on from; absent when there is none. */
  readonly session?: SavedSession;
}

/** Saves the game to the slot that is played. None of it ever throws. */
export interface Saving {
  readonly start: Start;
  /**
   * The age preset of the slot, or "explorer" when none was picked yet or this
   * game does not know the one that was. The slot keeps what is in it.
   */
  readonly preset: Preset;
  /**
   * Makes every later write hold what snapshot returns then. Until it is
   * called, the session that was in the slot is written back unchanged.
   */
  useSession(snapshot: () => SavedSession): void;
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
   * Throws for a saved session that the game cannot play on from. The save is
   * then kept aside and a new game starts. Without it every one is accepted.
   */
  readonly checkSession?: CheckSession;
  /**
   * The browser's navigator.storage, which is asked once to keep the saves,
   * after the first one is written.
   */
  readonly storageManager?: Partial<PersistenceManager>;
  readonly log?: (message: string) => void;
}

/**
 * Opens the save slot that was played last, or else slot 1, and says where the
 * game starts. The critter and preset in the slot are written back as they
 * were, and so is the session until useSession is called. A slot whose save
 * could be lost by writing to it is never written.
 */
export function openSaving({
  store,
  mapOverride,
  checkSession,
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
    checkSession,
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

  /** Gives the session to write. */
  let snapshotSession = () => progress?.session;
  /** Where the critter is at the flush under way. */
  let place: Place;
  const autosaver = createAutosaver(askingStore, key, () => ({
    critter,
    preset,
    progress: {
      map: place.map,
      x: place.position.x,
      y: place.position.y,
      session: snapshotSession(),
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
    start: {
      ...placeToStart(mapOverride, progress),
      ...(progress?.session && { session: progress.session }),
    },
    preset: preset === "little-explorer" ? preset : "explorer",
    useSession(snapshot) {
      snapshotSession = snapshot;
    },
    markDirty: () => autosaver.markDirty(),
    flush,
    saveNow(at) {
      autosaver.markDirty();
      flush(at);
    },
  };
}

function placeToStart(
  mapOverride?: string,
  progress?: Progress,
): Pick<Start, "map" | "position"> {
  if (mapOverride !== undefined) {
    return { map: mapOverride };
  }
  if (!progress) {
    return { map: DEFAULT_MAP };
  }
  return { map: progress.map, position: new Vec(progress.x, progress.y) };
}
