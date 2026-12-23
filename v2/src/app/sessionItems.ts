import type { Session } from "../rules/session/session";
import type { ActorItems } from "./actors";

/**
 * The items of the map with this name, those in its pots too, as the session keeps
 * them: it says which are shown, and gets the ones that the critter picks up. One
 * that it refuses, because of a mistake in the map file, is logged and then gone.
 */
export function sessionItems(session: Session, map: string): ActorItems {
  const refused = new Set<number>();
  return {
    shown: ({ objectId, quest }) =>
      !refused.has(objectId) && session.itemShown({ map, objectId }, quest),
    pick({ objectId, itemId }) {
      try {
        session.collect({ map, objectId }, itemId);
      } catch (error) {
        // It must not keep the player from the rest of the game.
        console.error(error);
        refused.add(objectId);
      }
    },
  };
}
