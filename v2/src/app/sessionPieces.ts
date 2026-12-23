import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Session } from "../rules/session/session";
import type { ActorPieces } from "./actors";

/**
 * The puzzle pieces of the map with this name, as the session remembers them. It
 * also gets what the critter solves, opens and cuts there. The catalog tells what
 * the held items let the critter do.
 */
export function sessionPieces(
  session: Session,
  map: string,
  catalog: ItemCatalog,
): ActorPieces {
  return {
    puzzleSolved: (id) => session.puzzleSolved({ map, id }),
    onSolved: (id) => session.solvePuzzle({ map, id }),
    doorOpened: (objectId) => session.doorOpened({ map, objectId }),
    unlockDoor: (objectId) => session.unlockDoor({ map, objectId }),
    brambleCut: (objectId) => session.brambleCut({ map, objectId }),
    onBrambleCut: (objectId) => session.cutBramble({ map, objectId }),
    holds: (ability) =>
      catalog
        .items()
        .some(
          ({ id }) =>
            catalog.ability(id) === ability && session.itemCount(id) > 0,
        ),
  };
}
