import { HEART } from "../rules/combat/drops";
import type { Session } from "../rules/session/session";
import type { ActorItems } from "./actors";

/**
 * The items lying on the map with this name, as the session keeps them: it says
 * which are shown, and gets the ones that the critter picks up. One that it
 * refuses, because of a mistake in the map file, is logged and then gone. What a
 * pot left goes to the session too, except a heart: that does nothing until the
 * critter can lose petals (#137).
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
    pickDrop(itemId) {
      if (itemId === HEART) {
        return;
      }
      try {
        session.collectDrop(itemId);
      } catch (error) {
        // As above.
        console.error(error);
      }
    },
  };
}

/**
 * Which sticker the session has on a wall slot of the map with this name, by the
 * object id of the slot; undefined for an empty one.
 */
export function sessionStickers(
  session: Session,
  map: string,
): (objectId: number) => string | undefined {
  return (objectId) => session.decoration({ map, objectId });
}
