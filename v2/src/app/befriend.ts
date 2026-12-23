import { snackChoices } from "../rules/critter/snackTime";
import type { Species } from "../rules/critter/species";
import type { Commands } from "../rules/input/commands";
import type { Catalog as ItemCatalog, Item } from "../rules/inventory/catalog";
import type { Sounds } from "../rules/minigame/input";
import { SnackRound } from "../rules/minigame/snackRound";
import type { Session } from "../rules/session/session";
import type { WildCritter, Wildlife } from "./wildlife";

/** What the player chooses from when they meet a wild critter. */
export interface SnackChoice {
  readonly species: Species;
  /** Three snacks, in the order to show them. */
  readonly snacks: readonly Item[];
}

/** Shows a round of Snack Time and reports the taps on it, and nothing more. */
export interface BefriendView {
  /** Opens a new choice. How its round stands follows at once, with show. */
  open(choice: SnackChoice): void;
  /** Shows how the open round stands now. Called again on every tick. */
  show(round: SnackRound): void;
  /**
   * The snack tapped since the last call, or since the choice opened, counted
   * from 0 at the left; undefined when there was no tap on a snack.
   */
  takePick(): number | undefined;
  /** Closes the choice. */
  close(): void;
}

export interface BefrienderOptions {
  /** Knows which species are befriended, and hears of every befriending. */
  readonly session: Pick<Session, "stickers" | "befriend">;
  /** The wild critters of the map that the player is on. */
  readonly wildlife: Pick<Wildlife, "critters" | "cheer" | "remove">;
  /** Has the snacks to choose from. */
  readonly items: ItemCatalog;
  readonly view: BefriendView;
  /** Plays the sound effects; without it befriending is silent. */
  readonly sounds?: Sounds;
}

/** Decides what comes of meeting a wild critter. */
export interface Befriender {
  /**
   * The player meets the wild critter with this id. One of a new species is
   * offered a snack, and one of a species that is befriended already is
   * befriended again. An id that is not on the map is ignored.
   */
  meet(id: number): void;
  /**
   * Runs one tick of the open round of Snack Time, if any, with what the player
   * asks for on this tick. The right snack befriends the critter at once; its
   * heart, or its leaving the map, waits until the reaction was shown and the
   * choice closes. Call it before meet in a tick, so that the paw press that
   * meets a critter does not also offer it a snack.
   */
  update(
    dtSeconds: number,
    commands: Pick<Commands, "move" | "paw" | "backpack">,
  ): void;
  /** Whether a round is open. */
  isOpen(): boolean;
}

/** Makes the befriender for one stay on a map, with no round open. */
export function createBefriender({
  session,
  wildlife,
  items,
  view,
  sounds,
}: BefrienderOptions): Befriender {
  /** The round that is open, and the critter it is played with. */
  let open: { critterId: number; round: SnackRound } | undefined;

  function befriend(species: Species) {
    session.befriend(species.id, [], "");
  }

  /** Opens a round of Snack Time. Nothing is taken from what the player holds. */
  function offerSnacks({ id, species }: WildCritter) {
    const snacks = snackChoices(species, items);
    const round = new SnackRound(species, snacks, {
      sounds,
      onEnd(ending) {
        if (ending === "befriended") {
          befriend(species);
        }
      },
    });
    view.open({ species, snacks });
    view.show(round);
    open = { critterId: id, round };
  }

  /**
   * Meets a critter whose species is befriended already. #141 plays Follow the
   * Bounce here, and befriends the critter when that is won.
   */
  function meetAgain({ id, species }: WildCritter) {
    befriend(species);
    wildlife.cheer(id);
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
    update(dtSeconds, { move, paw, backpack }) {
      if (!open) {
        return;
      }
      const { critterId, round } = open;
      const pick = view.takePick();
      round.update(dtSeconds, { moveX: move.x, paw, menu: backpack, pick });
      if (!round.done) {
        view.show(round);
        return;
      }
      open = undefined;
      view.close();
      if (round.phase === "hearts") {
        wildlife.cheer(critterId);
      } else {
        wildlife.remove(critterId);
      }
    },
    isOpen: () => open !== undefined,
  };
}
