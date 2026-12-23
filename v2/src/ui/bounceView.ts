import type { Species } from "../rules/critter/species";
import type { Lang } from "../rules/i18n/i18n";
import type { BounceRound } from "../rules/minigame/bounceRound";
import { createButton, createPart, createPicture, iconUrl } from "./parts";
import type { GameScreen, Screens } from "./screens";
import type { AssetUrl } from "./theme";

/**
 * The flowers from left to right: the class that gives each its colours in
 * ui.css, and its name for a screen reader. The names are here because the
 * string tables have none for them.
 */
const FLOWERS: readonly {
  readonly className: string;
  readonly name: Readonly<Record<Lang, string>>;
}[] = [
  {
    className: "bounce-flower-red",
    name: { sv: "Röd blomma", en: "Red flower" },
  },
  {
    className: "bounce-flower-yellow",
    name: { sv: "Gul blomma", en: "Yellow flower" },
  },
  {
    className: "bounce-flower-blue",
    name: { sv: "Blå blomma", en: "Blue flower" },
  },
];

/** How many hearts rise from each flower when the round is won. */
const HEARTS_PER_FLOWER = 2;

/** How long the hearts of a flower wait for those to its left, in seconds. */
const FLOWER_DELAY = 0.18;

/** How long a heart waits for the one before it from its flower, in seconds. */
const HEART_DELAY = 0.375;

export interface BounceViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** The player's language, for the names of the critter and the flowers. */
  lang: Lang;
  /** Where Follow the Bounce opens. */
  screens: Screens;
}

/** Whom the player plays with. */
export interface BounceContent {
  readonly species: Pick<Species, "name">;
}

/** What the view shows of a BounceRound. */
export type BounceState = Pick<
  BounceRound,
  | "phase"
  | "progress"
  | "shownFlower"
  | "highlightedFlower"
  | "wrongFlower"
  | "hoppingFlower"
>;

/**
 * The screen of Follow the Bounce, on which the player sees the flowers bounce
 * and presses them in the same order.
 */
export interface BounceView extends GameScreen {
  /** Opens the screen for a new round. Call show next, for its state. */
  open(content: BounceContent): void;
  /** Shows how the round stands now. Cheap to call when nothing changed. */
  show(state: BounceState): void;
  /**
   * The flower pressed since the last call, or since the screen opened, counted
   * from 0 at the left; undefined when none was. The last of two presses counts.
   */
  takePick(): number | undefined;
  /** Closes the screen. */
  close(): void;
}

/**
 * Makes the screen of Follow the Bounce: a panel with the critter's name and
 * three flowers to press. Its element fills the screens layer, but only the
 * flowers can be pressed.
 *
 * It marks the flower that bounces, the highlighted one, the wrong one and the
 * phase of the round, and ui.css draws and animates them.
 */
export function createBounceView({
  url,
  lang,
  screens,
}: BounceViewOptions): BounceView {
  /** The flower pressed since the last takePick. */
  let picked: number | undefined;
  /** The progress of the round that is shown. */
  let shownProgress = 0;

  const name = createPart("bounce-name");
  const pictures = FLOWERS.map(() =>
    createPart(
      "bounce-picture",
      createPart("bounce-stem"),
      createPart("bounce-head"),
    ),
  );
  const buttons = FLOWERS.map((flower, i) => {
    const button = createButton(
      flower.name[lang],
      `bounce-flower ${flower.className}`,
      () => {
        picked = i;
      },
    );
    button.append(pictures[i], ...createHearts(i));
    return button;
  });
  const panel = createPart(
    "bounce-panel panel",
    name,
    createPart("bounce-flowers", ...buttons),
  );
  const element = createPart("bounce", panel);

  /** Makes the hearts of a flower, which ui.css hides until the cheer. */
  function createHearts(flower: number) {
    return Array.from({ length: HEARTS_PER_FLOWER }, (_, i) => {
      const heart = createPicture("bounce-heart");
      heart.src = iconUrl(url, "heart");
      const delay = flower * FLOWER_DELAY + i * HEART_DELAY;
      heart.style.animationDelay = `${delay}s`;
      return heart;
    });
  }

  return {
    element,
    open({ species }) {
      // As in v1, a critter without a name in this language has the English one.
      name.textContent = species.name[lang] || species.name.en;
      picked = undefined;
      screens.show({ element });
    },
    show({
      phase,
      progress,
      shownFlower,
      highlightedFlower,
      wrongFlower,
      hoppingFlower,
    }) {
      element.dataset.phase = phase;
      buttons.forEach((button, i) => {
        const mark = (what: string, on: boolean) =>
          button.classList.toggle(`bounce-flower-${what}`, on);
        mark("bouncing", i === shownFlower || i === hoppingFlower);
        mark("highlighted", phase === "repeating" && i === highlightedFlower);
        mark("wrong", i === wrongFlower);
      });
      if (progress !== shownProgress && hoppingFlower !== undefined) {
        // Starts its animation anew, for a flower that is pressed a second time
        // while it still bounces.
        buttons[hoppingFlower].prepend(pictures[hoppingFlower]);
      }
      shownProgress = progress;
    },
    takePick() {
      const pick = picked;
      picked = undefined;
      return pick;
    },
    close: () => screens.hide(),
  };
}
