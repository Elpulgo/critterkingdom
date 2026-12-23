import type { Species } from "../rules/critter/species";
import type {
  Ability,
  Catalog as ItemCatalog,
} from "../rules/inventory/catalog";
import type { Session } from "../rules/session/session";
import { gateOpens } from "../rules/world/gates";
import type { ActorPieces } from "./actors";

/**
 * The puzzle pieces and gates of the map with this name, as the session remembers
 * them. It also gets what the critter solves, opens and cuts there. The catalog
 * tells what the held items let the critter do, and species what its companion
 * does.
 */
export function sessionPieces(
  session: Session,
  map: string,
  catalog: ItemCatalog,
  species: readonly Species[],
): ActorPieces {
  const holds = (ability: Ability) =>
    catalog
      .items()
      .some(
        ({ id }) =>
          catalog.ability(id) === ability && session.itemCount(id) > 0,
      );
  const companionLights = () => {
    const companion = session.companion();
    return species.some(
      ({ id, ability }) => id === companion && ability === "light",
    );
  };

  return {
    puzzleSolved: (id) => session.puzzleSolved({ map, id }),
    onSolved: (id) => session.solvePuzzle({ map, id }),
    doorOpened: (objectId) => session.doorOpened({ map, objectId }),
    unlockDoor: (objectId) => session.unlockDoor({ map, objectId }),
    brambleCut: (objectId) => session.brambleCut({ map, objectId }),
    onBrambleCut: (objectId) => session.cutBramble({ map, objectId }),
    holds,
    gateOpen: (gate) =>
      gateOpens(gate, {
        lightsTheDark: companionLights() || holds("light"),
        questDone: (quest) => session.questStatus(quest) === "done",
      }),
  };
}
