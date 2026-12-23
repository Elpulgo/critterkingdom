import type { Species } from "../rules/critter/species";
import type { Lang } from "../rules/i18n/i18n";
import type { Item } from "../rules/inventory/catalog";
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

/** What the player chooses from, and who hears what they chose. */
export interface SnackContent {
  readonly species: Pick<Species, "name">;
  /** In the order to show them. */
  readonly snacks: readonly Pick<Item, "id" | "name" | "icon">[];
  /** How many wrong snacks may be given before the critter hops off. */
  readonly triesLeft: number;
  /** Called with the item id of each snack that the player presses. */
  offer(snackId: string): void;
}

/**
 * The screen on which the player gives a wild critter a snack. It is the plain
 * one that the befriender uses until #141 brings Snack Time's own look.
 */
export interface SnackView extends GameScreen {
  /** Opens the screen with a new choice. */
  open(content: SnackContent): void;
  /** Shows that the snack was wrong, with this many tries left. */
  giggle(triesLeft: number): void;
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

  /** The tries that the open choice started with. */
  let allTries = 0;
  /** What the last pointer to go down on this choice went down on. */
  let pressedOn: EventTarget | null = null;

  element.addEventListener("pointerdown", ({ target }) => {
    pressedOn = target;
  });

  function showTries(left: number) {
    // Without words, because the string tables have none for it.
    tries.setAttribute("aria-label", `${left}/${allTries}`);
    tries.replaceChildren(
      ...Array.from({ length: allTries }, (_, i) =>
        createPart(i < left ? "snacks-try" : "snacks-try snacks-try-used"),
      ),
    );
  }

  function createSnackButton(
    snack: SnackContent["snacks"][number],
    offer: SnackContent["offer"],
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
        offer(snack.id);
      }
    });
    return button;
  }

  return {
    element,
    open({ species, snacks, triesLeft, offer }) {
      // As in v1, a critter without a name in this language has its English one.
      name.textContent = species.name[lang] || species.name.en;
      allTries = triesLeft;
      showTries(triesLeft);
      choices.replaceChildren(
        ...snacks.map((snack) => createSnackButton(snack, offer)),
      );
      pressedOn = null;
      screens.show({ element });
    },
    giggle: showTries,
    close: () => screens.hide(),
  };
}
