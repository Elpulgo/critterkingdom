import type { Lang } from "../rules/i18n/i18n";
import type { Commands } from "../rules/input/commands";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Quest } from "../rules/quest/definition";
import type { Rng } from "../rules/random";
import type { Session } from "../rules/session/session";
import { Celebration } from "../rules/ui/celebration";
import { createCelebrationView } from "../ui/celebrationView";
import type { Screens } from "../ui/screens";
import type { AssetUrl } from "../ui/theme";

export interface CelebratorOptions {
  /** Tells which quests are completed. */
  session: Pick<Session, "onChange" | "questEntries">;
  /** Gives the icon of the reward item. */
  items: ItemCatalog;
  /** The player's language, for the quest's title. */
  lang: Lang;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Spreads the confetti. */
  rng: Rng;
  /** Where the celebrations open. */
  screens: Screens;
}

/** Celebrates every quest that the player completes, one at a time. */
export interface Celebrator {
  /**
   * Runs one tick of the open celebration, if any, with the taps since the last
   * one and the paw of this tick, and closes it when the player has seen it.
   * Then, with no screen open, it opens the celebration of the quest that was
   * completed first of those not celebrated yet. Call it last in a tick: the
   * press that closes a celebration is not for the world, and between two
   * celebrations there is no tick for the world either.
   */
  update(dtSeconds: number, commands: Pick<Commands, "paw">): void;
  /** Whether a celebration is open. */
  isOpen(): boolean;
}

/** Makes the celebrator, for the quests that are completed from now on. */
export function createCelebrator({
  session,
  items,
  lang,
  t,
  url,
  rng,
  screens,
}: CelebratorOptions): Celebrator {
  /** The quests completed and not celebrated yet, oldest first. */
  const finished: Quest[] = [];
  let celebration: Celebration | undefined;
  let tapped = false;

  session.onChange((change) => {
    if (change.kind !== "completed") {
      return;
    }
    const entry = session
      .questEntries()
      .find(({ quest }) => quest.id === change.quest);
    if (entry) {
      finished.push(entry.quest);
    }
  });

  function openNext() {
    const quest = finished.shift();
    if (!quest) {
      return;
    }
    try {
      const opened = new Celebration(quest, items, lang, t);
      const onPress = () => {
        tapped = true;
      };
      screens.show(createCelebrationView(opened, { url, rng, onPress }));
      celebration = opened;
      tapped = false;
    } catch (error) {
      // A quest whose giver has no portrait must not keep the player from the
      // rest of the game.
      console.error(error);
    }
  }

  return {
    update(dtSeconds, { paw }) {
      if (celebration) {
        celebration.update(dtSeconds, { paw, tap: tapped });
        tapped = false;
        if (celebration.done()) {
          celebration = undefined;
          screens.hide();
        }
      }
      if (!screens.isOpen()) {
        openNext();
      }
    },
    isOpen: () => celebration !== undefined,
  };
}
