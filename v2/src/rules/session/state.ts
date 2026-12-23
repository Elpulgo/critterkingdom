import { Fields } from "../content/fields";
import type { TimeOfDay } from "../critter/species";
import type { Catalog } from "../inventory/catalog";
import {
  type InventoryState,
  restoreInventory,
  snapshot as snapshotInventory,
} from "../inventory/state";
import type { Quest } from "../quest/definition";
import {
  type QuestLogState,
  restoreQuestLog,
  snapshot as snapshotQuestLog,
} from "../quest/state";
import { type Session, sessionFrom } from "./session";

/**
 * Everything in a session that a save keeps. It is a plain JSON value in the
 * shape v1 saves. A v1 save also has solved puzzles, opened doors, cut brambles
 * and wall stickers, which v2 does not know yet.
 */
export interface SessionState {
  readonly quests: QuestLogState;
  readonly inventory: InventoryState;
  /** The picked map items, sorted by map name and then object id. */
  readonly picked: readonly PickedState[];
}

/** One picked map item: its map's name and its object id there. */
export interface PickedState {
  readonly map: string;
  readonly object: number;
}

/**
 * The state of the session, for restoreSession. Later changes to the session do
 * not show in it.
 */
export function snapshotSession(session: Session): SessionState {
  return {
    quests: snapshotQuestLog({ entries: () => session.questEntries() }),
    inventory: snapshotInventory(session.inventory()),
    picked: session
      .picked()
      .map(({ map, objectId }) => ({ map, object: objectId })),
  };
}

/**
 * A session over the quests and the item catalog that stands where the state
 * says. The state is a SessionState as read from a save; a field that is absent
 * or null counts as empty, and fields that v2 does not know are ignored. A map
 * item listed as picked more than once is kept once. timeOfDay is as
 * createSession says.
 *
 * Throws where restoreQuestLog and restoreInventory do, for example for a step
 * outside a quest's steps and an item not in the catalog, and for a field of
 * the wrong JSON type.
 */
export function restoreSession(
  quests: readonly Quest[],
  catalog: Catalog,
  state: unknown,
  timeOfDay?: () => TimeOfDay,
): Session {
  const saved = new Fields(state, "session");
  const picked = saved.objects("picked").map((item) => ({
    map: item.text("map"),
    objectId: item.wholeNumber("object"),
  }));
  // Fields has checked that the state is an object. The two parts are read by
  // their own modules, which check them.
  const parts = state as { quests?: unknown; inventory?: unknown };
  const log = restoreQuestLog(quests, parts.quests ?? {});
  const inventory = restoreInventory(catalog, parts.inventory ?? {});
  return sessionFrom({ log, inventory, picked }, catalog, timeOfDay);
}
