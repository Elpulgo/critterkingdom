import type { TimeOfDay } from "../rules/critter/species";
import type { Catalog } from "../rules/inventory/catalog";
import type { Quest } from "../rules/quest/definition";
import { createSession, type Session } from "../rules/session/session";
import { restoreSession } from "../rules/session/state";
import type { Saving } from "./save/saving";

export interface OpenSessionOptions {
  readonly saving: Saving;
  /** Every quest of the game: the save loses the progress on any other. */
  readonly quests: readonly Quest[];
  readonly catalog: Catalog;
  /** As createSession says. */
  readonly timeOfDay?: () => TimeOfDay;
}

/**
 * The session that the loaded save holds, or a new one when it has none. One
 * that cannot be restored is discarded, which logs why, and a new one starts.
 * From then on every save point of the session is one of saving. The caller
 * still has to give saving the session's snapshot at every flush. Never throws
 * because of what is in the save.
 */
export function openSession(options: OpenSessionOptions): Session {
  const session = loadedOrNew(options);
  session.onSavePoint(() => options.saving.markDirty());
  return session;
}

function loadedOrNew({
  saving,
  quests,
  catalog,
  timeOfDay,
}: OpenSessionOptions): Session {
  if (saving.session !== undefined) {
    try {
      return restoreSession(quests, catalog, saving.session, timeOfDay);
    } catch (error) {
      saving.discardSession(error);
    }
  }
  return createSession(quests, catalog, {}, timeOfDay);
}
