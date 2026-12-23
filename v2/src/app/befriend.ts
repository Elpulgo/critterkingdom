import {
  type Outcome,
  SnackTime,
  snackChoices,
} from "../rules/critter/snackTime";
import type { Species } from "../rules/critter/species";
import type { Catalog as ItemCatalog, Item } from "../rules/inventory/catalog";
import type { Session } from "../rules/session/session";
import type { WildCritter, Wildlife } from "./wildlife";

/** What the player chooses from when they meet a wild critter. */
export interface SnackChoice {
  readonly species: Species;
  /** Three snacks, in the order to show them. */
  readonly snacks: readonly Item[];
  /** How many wrong snacks may be given before the critter hops off. */
  readonly triesLeft: number;
  /**
   * Gives the critter the snack with this item id. The view hears how the critter
   * reacts before this returns. Once the view was closed it does nothing.
   */
  offer(snackId: string): void;
}

/** Shows the snack choice and how the critter reacts, and nothing more. */
export interface BefriendView {
  /** Shows a new choice, in place of one that is still open. */
  open(choice: SnackChoice): void;
  /** The snack was wrong. The view stays open, with this many tries left. */
  giggle(triesLeft: number): void;
  /** The choice is over, because the critter is befriended or hopped off. */
  close(outcome: Exclude<Outcome, "giggled">): void;
}

export interface BefrienderOptions {
  /** Knows which species are befriended, and hears of every befriending. */
  readonly session: Pick<Session, "stickers" | "befriend">;
  /** The wild critters of the map that the player is on. */
  readonly wildlife: Pick<Wildlife, "critters" | "cheer" | "remove">;
  /** Has the snacks to choose from. */
  readonly items: ItemCatalog;
  readonly view: BefriendView;
}

/** Decides what comes of meeting a wild critter. */
export interface Befriender {
  /**
   * The player meets the wild critter with this id. One of a new species is
   * offered a snack, and one of a species that is befriended already is
   * befriended again. An id that is not on the map is ignored.
   */
  meet(id: number): void;
}

/** Makes the befriender for one stay on a map. */
export function createBefriender({
  session,
  wildlife,
  items,
  view,
}: BefrienderOptions): Befriender {
  function befriend({ id, species }: WildCritter) {
    session.befriend(species.id, [], "");
    wildlife.cheer(id);
  }

  /** Opens a round of Snack Time. Nothing is taken from what the player holds. */
  function offerSnacks(critter: WildCritter) {
    const { id, species } = critter;
    const snacks = snackChoices(species, items);
    const round = new SnackTime(species);
    let over = false;

    function offer(snackId: string) {
      if (over) {
        return;
      }
      const outcome = round.offer(snackId);
      if (outcome === "giggled") {
        view.giggle(round.triesLeft);
        return;
      }
      over = true;
      view.close(outcome);
      if (outcome === "befriended") {
        befriend(critter);
      } else {
        wildlife.remove(id);
      }
    }

    view.open({ species, snacks, triesLeft: round.triesLeft, offer });
  }

  /**
   * Meets a critter whose species is befriended already. #141 plays Follow the
   * Bounce here, and befriends the critter when that is won.
   */
  function meetAgain(critter: WildCritter) {
    befriend(critter);
  }

  return {
    meet(id) {
      const critter = wildlife.critters().find((each) => each.id === id);
      if (!critter) {
        return;
      }
      if (session.stickers().includes(critter.species.id)) {
        meetAgain(critter);
        return;
      }
      try {
        offerSnacks(critter);
      } catch (error) {
        // A mistake in the data files must not keep the player from the rest of
        // the game.
        console.error(error);
      }
    },
  };
}
