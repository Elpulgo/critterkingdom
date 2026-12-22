import type { Rng } from "../rules/random";
import type { Celebration } from "../rules/ui/celebration";
import {
  createPart,
  createPicture,
  iconUrl,
  MAIN_BUTTON,
  portraitUrl,
} from "./parts";
import type { GameScreen } from "./screens";
import type { AssetUrl } from "./theme";

/** How many pieces of confetti fall at once. */
const CONFETTI_PIECES = 48;

/** The slowest and the fastest fall over the whole screen, in seconds. */
const MAX_FALL_SECONDS = 5;
const MIN_FALL_SECONDS = 2.6;

/** The colours of v1's confetti, as the variables that theme.ts sets. */
const CONFETTI_COLORS = [
  "--color-sunny-yellow",
  "--color-poppy-red",
  "--color-leaf-green",
  "--color-deep-water-blue",
  "--color-orchid-purple",
  "--color-fox-orange",
];

export interface CelebrationViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Spreads the confetti: the same numbers give the same rain. */
  rng: Rng;
  /** Called when the player taps anywhere on the screen. */
  onPress: () => void;
}

/** What the view shows of a Celebration. */
export type CelebrationContent = Pick<
  Celebration,
  "heading" | "title" | "giver" | "name" | "face" | "rewardIcons"
>;

/**
 * Makes the screen for one finished quest: a panel with the heading, the quest's
 * title, the giver's portrait and name and a picture of each part of the reward,
 * under falling confetti. Its element fills the screens layer, so that a tap
 * anywhere on the screen counts.
 */
export function createCelebrationView(
  { heading, title, giver, name, face, rewardIcons }: CelebrationContent,
  { url, rng, onPress }: CelebrationViewOptions,
): GameScreen {
  const portrait = createPicture("celebration-portrait");
  portrait.src = portraitUrl(url, giver, face);
  const giverPart = createPart(
    "celebration-giver",
    portrait,
    createText("celebration-name", name),
  );

  const rewards = rewardIcons.map((icon) => {
    const picture = createPicture("celebration-reward");
    picture.src = iconUrl(url, icon);
    return picture;
  });

  const panel = createPart(
    "celebration-panel panel",
    createText("celebration-heading", heading),
    createText("celebration-title", title),
    createPart(
      "celebration-body",
      giverPart,
      // Without a reward, the giver has the middle of the panel.
      ...(rewards.length > 0
        ? [createPart("celebration-rewards", ...rewards)]
        : []),
    ),
  );

  const element = createPart("celebration", panel, createConfetti(rng));
  element.addEventListener("pointerdown", ({ button }) => {
    if (button === MAIN_BUTTON) {
      onPress();
    }
  });
  return { element };
}

/** Makes the confetti; ui.css lets each piece fall again and again. */
function createConfetti(rng: Rng): HTMLElement {
  const pieces = Array.from({ length: CONFETTI_PIECES }, () => {
    const piece = createPart("confetti-piece");
    const fallSeconds =
      MIN_FALL_SECONDS + rng() * (MAX_FALL_SECONDS - MIN_FALL_SECONDS);
    const color = CONFETTI_COLORS[Math.floor(rng() * CONFETTI_COLORS.length)];
    Object.assign(piece.style, {
      left: `${rng() * 100}%`,
      // All of them have come in once the slowest has fallen, evenly spread.
      animationDelay: `${rng() * fallSeconds}s`,
      animationDuration: `${fallSeconds}s`,
      color: `var(${color})`,
    });
    return piece;
  });
  return createPart("confetti", ...pieces);
}

function createText(className: string, text: string): HTMLElement {
  const part = createPart(className);
  part.textContent = text;
  return part;
}
