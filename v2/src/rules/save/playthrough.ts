import { SaveError, decode } from "./save";
import type { Critter, SaveGame } from "./save";
import type { Store } from "./store";

/** Added to a slot's key to name where its unreadable save is kept. */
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
 * Reads what the game starts from out of the slot's key. Never throws.
 *
 * A corrupt save is first copied unchanged to the key with "-broken" added;
 * then a new game may use the slot. When that copy fails, when the save is
 * from a newer game or when the store cannot load it, a new game starts that
 * must not be saved.
 */
export function loadPlaythrough(store: Store, key: string): Playthrough {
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
    return { critter, preset, ...(progress && { progress }), autosave: true };
  } catch (error) {
    if (hasCode(error, "newer-version")) {
      return newGame(
        false,
        `save ${key}: ${error}; playing without saving so it is kept`,
      );
    }
    const { autosave, problem } = keepBroken(store, key, error);
    return newGame(autosave, problem);
  }
}

/**
 * Copies the text of a slot that cannot be used unchanged to the key with
 * "-broken" added, so that a new game may use the slot. Never throws: autosave
 * is false when the copy fails, and the game must then never write to the slot.
 * The problem is a line to log, with why the save cannot be used.
 */
export function keepBroken(
  store: Store,
  key: string,
  why: unknown,
): Required<Pick<Playthrough, "autosave" | "problem">> {
  const broken = key + BROKEN_SUFFIX;
  try {
    store.save(broken, store.load(key));
  } catch (error) {
    return {
      autosave: false,
      problem: `save ${key}: ${why}; keeping it under ${broken} failed: ${error}; playing without saving`,
    };
  }
  return {
    autosave: true,
    problem: `save ${key}: ${why}; kept it under ${broken} and started a new game`,
  };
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
