import { snackChoices } from "../rules/critter/snackTime";
import type { Species } from "../rules/critter/species";
import type { Commands } from "../rules/input/commands";
import type { Catalog as ItemCatalog, Item } from "../rules/inventory/catalog";
import { BounceRound } from "../rules/minigame/bounceRound";
import type { MiniGameInput, Sounds } from "../rules/minigame/input";
import { SnackRound } from "../rules/minigame/snackRound";
import type { Rng } from "../rules/random";
import type { Session } from "../rules/session/session";
import type { WildCritter, Wildlife } from "./wildlife";

/** What the player chooses from when they meet a wild critter. */
export interface SnackChoice {
  readonly species: Species;
  /** Three snacks, in the order to show them. */
  readonly snacks: readonly Item[];
}

/** Shows a round of a mini-game and reports the taps on it, nothing more. */
interface RoundView<Round> {
  /** Shows how the open round stands now. Called again on every tick. */
  show(round: Round): void;
  /**
   * The snack or flower tapped since the last call, or since the round opened,
   * counted from 0 at the left; undefined when there was no tap on one.
   */
  takePick(): number | undefined;
  /** Closes the round. */
  close(): void;
}

/** Shows Snack Time. */
export interface BefriendView extends RoundView<SnackRound> {
  /** Opens a new choice. How its round stands follows at once, with show. */
  open(choice: SnackChoice): void;
}

/** Shows Follow the Bounce. */
export interface BefriendBounceView extends RoundView<BounceRound> {
  /** Opens for a new round. How the round stands follows at once, with show. */
  open(content: Pick<SnackChoice, "species">): void;
}

export interface BefrienderOptions {
  /** Knows which species are befriended, and hears of every befriending. */
  readonly session: Pick<Session, "stickers" | "befriend">;
  /** The wild critters of the map that the player is on. */
  readonly wildlife: Pick<Wildlife, "critters" | "cheer" | "remove">;
  /** Has the snacks to choose from. */
  readonly items: ItemCatalog;
  /** Shows Snack Time, for a critter of a new species. */
  readonly view: BefriendView;
  /** Shows Follow the Bounce, for one of a species befriended already. */
  readonly bounceView: BefriendBounceView;
  /** Draws the order in which the flowers of Follow the Bounce bounce. */
  readonly rng: Rng;
  /** Plays the sound effects; without it befriending is silent. */
  readonly sounds?: Sounds;
}

/** Decides what comes of meeting a wild critter. */
export interface Befriender {
  /**
   * The player meets the wild critter with this id. One of a new species is
   * offered a snack, and one of a species that is befriended already plays
   * Follow the Bounce. An id that is not on the map is ignored.
   */
  meet(id: number): void;
  /**
   * Runs one tick of the open round, if any, with what the player asks for on
   * this tick. The right snack, or the last right flower, befriends the critter
   * at once; its heart, or its leaving the map, waits until the reaction was
   * shown and the round closes. The backpack command leaves Follow the Bounce,
   * which changes nothing. Call it before meet in a tick, so that the paw press
   * that meets a critter does not also offer it a snack.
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
  bounceView,
  rng,
  sounds,
}: BefrienderOptions): Befriender {
  /** Runs one tick of the round that is open. */
  let runOpenRound:
    | ((dtSeconds: number, input: Omit<MiniGameInput, "pick">) => void)
    | undefined;

  /** Has update run the round until it is done, and then closes its view. */
  function play<Round extends SnackRound | BounceRound>(
    round: Round,
    view: RoundView<Round>,
    onClosed: () => void,
  ) {
    view.show(round);
    runOpenRound = (dtSeconds, input) => {
      round.update(dtSeconds, { ...input, pick: view.takePick() });
      if (!round.done) {
        view.show(round);
        return;
      }
      runOpenRound = undefined;
      view.close();
      onClosed();
    };
  }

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
    play(round, view, () => {
      if (round.phase === "hearts") {
        wildlife.cheer(id);
      } else {
        wildlife.remove(id);
      }
    });
  }

  /**
   * Opens a round of Follow the Bounce, for a critter whose species is
   * befriended already. Winning it befriends the critter again, and leaving it
   * changes nothing.
   */
  function meetAgain({ id, species }: WildCritter) {
    const round = new BounceRound(rng, {
      sounds,
      onWin: () => befriend(species),
    });
    bounceView.open({ species });
    play(round, bounceView, () => {
      if (round.phase === "cheering") {
        wildlife.cheer(id);
      }
    });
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
      runOpenRound?.(dtSeconds, { moveX: move.x, paw, menu: backpack });
    },
    isOpen: () => runOpenRound !== undefined,
  };
}
