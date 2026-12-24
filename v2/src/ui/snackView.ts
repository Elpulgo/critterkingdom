import { MAX_TRIES } from "../rules/critter/snackTime";
import type { Species } from "../rules/critter/species";
import type { Lang } from "../rules/i18n/i18n";
import type { Item } from "../rules/inventory/catalog";
import type { SnackRound } from "../rules/minigame/snackRound";
import { createPart, createPicture, iconUrl } from "./parts";
import type { GameScreen, Screens } from "./screens";
import type { AssetUrl } from "./theme";

/**
 * Where the hearts rise from the right snack, one after another: how far from
 * the middle of its button, as a part of the button's width inside its border.
 */
const HEART_OFFSETS = [0, -0.3, 0.3, -0.15, 0.15];

/** How long each heart waits for the one before it, in seconds. */
const HEART_DELAY = 0.15;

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

/** What the view shows of a SnackRound. */
export type SnackState = Pick<
  SnackRound,
  "phase" | "triesLeft" | "highlightedSnack" | "giggledSnack"
>;

/**
 * The screen of Snack Time, on which the player gives a wild critter a snack and
 * sees how it reacts.
 */
export interface SnackView extends GameScreen {
  /** Opens the screen with a new choice. Call show next, for its round. */
  open(content: SnackContent): void;
  /** Shows how the round stands now. Cheap to call when nothing changed. */
  show(state: SnackState): void;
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
 *
 * It marks the highlighted snack, the wrong one and the phase of the round, and
 * ui.css animates them for as long as the phase lasts.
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

  /** The buttons of the snacks, from left to right. */
  let buttons: HTMLButtonElement[] = [];
  /** The hearts for the right snack. */
  let hearts: HTMLImageElement[] = [];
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

  function createHeart(offset: number, index: number) {
    const heart = createPicture("snacks-heart");
    heart.src = iconUrl(url, "heart");
    Object.assign(heart.style, {
      left: `${50 + offset * 100}%`,
      animationDelay: `${index * HEART_DELAY}s`,
    });
    return heart;
  }

  return {
    element,
    open({ species, snacks }) {
      // As in v1, a critter without a name in this language has its English one.
      name.textContent = species.name[lang] || species.name.en;
      buttons = snacks.map(createSnackButton);
      choices.replaceChildren(...buttons);
      // Made this early so that their picture has loaded when they rise.
      hearts = HEART_OFFSETS.map(createHeart);
      pressedOn = null;
      picked = undefined;
      screens.show({ element });
    },
    show({ phase, triesLeft, highlightedSnack, giggledSnack }) {
      showTries(triesLeft);
      buttons.forEach((button, i) => {
        button.classList.toggle(
          "snacks-choice-highlighted",
          i === highlightedSnack,
        );
        button.classList.toggle("snacks-choice-wrong", i === giggledSnack);
      });
      if (phase === element.dataset.phase) {
        return;
      }
      element.dataset.phase = phase;
      if (phase === "hearts") {
        buttons[highlightedSnack].append(...hearts);
      }
    },
    takePick() {
      const pick = picked;
      picked = undefined;
      return pick;
    },
    close: () => screens.hide(),
  };
}
