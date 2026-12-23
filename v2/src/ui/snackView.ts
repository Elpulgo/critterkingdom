import { MAX_TRIES } from "../rules/critter/snackTime";
import type { Species } from "../rules/critter/species";
import type { Lang } from "../rules/i18n/i18n";
import type { Item } from "../rules/inventory/catalog";
import type { SnackRound } from "../rules/minigame/snackRound";
import { createPart, createPicture, iconUrl } from "./parts";
import type { GameScreen, Screens } from "./screens";
import type { AssetUrl } from "./theme";

export interface SnackViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** The player's language, for the names of the critter and the snacks. */
  lang: Lang;
  /** Where the snack choice opens. */
  screens: Screens;
}

/** What the player chooses from. */
export interface SnackContent {
  readonly species: Pick<Species, "name">;
  /** In the order to show them. */
  readonly snacks: readonly Pick<Item, "name" | "icon">[];
}

/**
 * The screen on which the player gives a wild critter a snack. It is the plain
 * one that the befriender uses until #141 brings Snack Time's own look.
 */
export interface SnackView extends GameScreen {
  /** Opens the screen with a new choice. Call show next, for its tries. */
  open(content: SnackContent): void;
  /** Shows how the round stands now. Cheap to call when nothing changed. */
  show(round: Pick<SnackRound, "triesLeft">): void;
  /**
   * The snack pressed since the last call, or since the screen opened, counted
   * from 0 at the left; undefined when none was. Of two presses the last counts.
   */
  takePick(): number | undefined;
  /** Closes the screen. */
  close(): void;
}

/**
 * Makes the snack choice: a panel with the critter's name, a dot for each try and
 * a button for each snack. Its element fills the screens layer, but only the
 * buttons can be pressed. It is empty before the first open.
 */
export function createSnackView({
  url,
  lang,
  screens,
}: SnackViewOptions): SnackView {
  const name = createPart("snacks-name");
  const tries = createPart("snacks-tries");
  // One picture to a screen reader, named after the count.
  tries.setAttribute("role", "img");
  const choices = createPart("snacks-choices");
  const panel = createPart("snacks-panel panel", name, tries, choices);
  const element = createPart("snacks", panel);

  /** The number of tries left that the dots show. */
  let shownTries: number | undefined;
  /** The snack pressed since the last takePick. */
  let picked: number | undefined;
  /** What the last pointer to go down on this choice went down on. */
  let pressedOn: EventTarget | null = null;

  element.addEventListener("pointerdown", ({ target }) => {
    pressedOn = target;
  });

  function showTries(left: number) {
    if (left === shownTries) {
      return;
    }
    shownTries = left;
    // Without words, because the string tables have none for it.
    tries.setAttribute("aria-label", `${left}/${MAX_TRIES}`);
    tries.replaceChildren(
      ...Array.from({ length: MAX_TRIES }, (_, i) =>
        createPart(i < left ? "snacks-try" : "snacks-try snacks-try-used"),
      ),
    );
  }

  function createSnackButton(
    snack: SnackContent["snacks"][number],
    index: number,
  ) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "snacks-choice button";
    const icon = createPicture("snacks-icon");
    icon.src = iconUrl(url, snack.icon);
    const label = document.createElement("span");
    label.textContent = snack.name[lang];
    button.append(icon, label);
    button.addEventListener("click", ({ detail }) => {
      // The tap that opens the screen can end on a button that came up under the
      // finger. A click without a pointer has a detail of 0, and always counts.
      if (detail === 0 || button.contains(pressedOn as Node | null)) {
        picked = index;
      }
    });
    return button;
  }

  return {
    element,
    open({ species, snacks }) {
      // As in v1, a critter without a name in this language has its English one.
      name.textContent = species.name[lang] || species.name.en;
      choices.replaceChildren(...snacks.map(createSnackButton));
      pressedOn = null;
      picked = undefined;
      screens.show({ element });
    },
    show: ({ triesLeft }) => showTries(triesLeft),
    takePick() {
      const pick = picked;
      picked = undefined;
      return pick;
    },
    close: () => screens.hide(),
  };
}
