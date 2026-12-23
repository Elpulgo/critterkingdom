import { SaveError, decode } from "./save";
import type { Critter, SaveGame } from "./save";
import type { Store } from "./store";

/** Added to a slot's key to name where its unusable save is kept. */
const BROKEN_SUFFIX = "-broken";

const NO_CRITTER: Critter = { name: "", species: "", colour: "" };

/**
 * What the game starts from. A new game has an empty critter, an empty preset
 * and no progress.
 */
export interface Playthrough extends Omit<SaveGame, "version"> {
  /**
   * False when writing to the slot could lose a save that no copy was kept
   * of. The game must then never write to the slot.
   */
  readonly autosave: boolean;
  /** Why the slot's save could not be used, as a line to log. */
  readonly problem?: string;
}

/**
 * Throws when the game data cannot hold the session of a save, as read from
 * its JSON.
 */
export type CheckSession = (state: unknown) => void;

/**
 * Reads what the game starts from out of the slot's key. Never throws. Without
 * checkSession every session is accepted.
 *
 * A save that is corrupt, or whose session checkSession refuses, is first
 * copied unchanged to the key with "-broken" added; then a new game may use the
 * slot. When that copy fails, when the save is from a newer game or when the
 * store cannot load it, a new game starts that must not be saved.
 */
export function loadPlaythrough(
  store: Store,
  key: string,
  checkSession?: CheckSession,
): Playthrough {
  let text: string;
  try {
    text = store.load(key);
  } catch (error) {
    if (hasCode(error, "not-found")) {
      return newGame(true);
    }
    return newGame(false, `save ${key}: ${error}; playing without saving`);
  }

  try {
    const { critter, preset, progress } = decode(text);
    if (progress?.session) {
      checkSession?.(progress.session);
    }
    return { critter, preset, ...(progress && { progress }), autosave: true };
  } catch (error) {
    if (hasCode(error, "newer-version")) {
      return newGame(
        false,
        `save ${key}: ${error}; playing without saving so it is kept`,
      );
    }
    return keepBroken(store, key, text, error);
  }
}

/** Copies the unusable text of a slot aside and starts a new game. */
function keepBroken(
  store: Store,
  key: string,
  text: string,
  why: unknown,
): Playthrough {
  const broken = key + BROKEN_SUFFIX;
  try {
    store.save(broken, text);
  } catch (error) {
    return newGame(
      false,
      `save ${key}: ${why}; keeping it under ${broken} failed: ${error}; playing without saving`,
    );
  }
  return newGame(
    true,
    `save ${key}: ${why}; kept it under ${broken} and started a new game`,
  );
}

function newGame(autosave: boolean, problem?: string): Playthrough {
  return {
    critter: NO_CRITTER,
    preset: "",
    autosave,
    ...(problem !== undefined && { problem }),
  };
}

function hasCode(error: unknown, code: SaveError["code"]): boolean {
  return error instanceof SaveError && error.code === code;
}
