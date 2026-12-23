import type { Preset } from "../rules/combat/enemies";
import {
  createClickButton,
  createPart,
  createPicture,
  createSpan,
  iconUrl,
  ignoreStrayClicks,
} from "./parts";
import type { GameScreen } from "./screens";
import type { AssetUrl } from "./theme";

/** Each preset's text, and v1's picture of it: more stars for the older child. */
const CHOICES: readonly {
  readonly preset: Preset;
  readonly labelKey: string;
  readonly stars: number;
}[] = [
  {
    preset: "little-explorer",
    labelKey: "ui.preset.little_explorer",
    stars: 1,
  },
  { preset: "explorer", labelKey: "ui.preset.explorer", stars: 2 },
];

export interface PresetPickerViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Called with the preset whose button the player presses. */
  onPick: (preset: Preset) => void;
}

/**
 * Makes the screen that asks who is playing: a picture button for each age
 * preset. There is no way to close it without a pick, so Esc and a tap beside the
 * buttons do nothing.
 */
export function createPresetPickerView({
  url,
  t,
  onPick,
}: PresetPickerViewOptions): GameScreen {
  const buttons = CHOICES.map(({ preset, labelKey, stars }) => {
    const picture = createSpan("preset-stars");
    for (let i = 0; i < stars; i++) {
      const star = createPicture("preset-star");
      star.src = iconUrl(url, "star");
      picture.append(star);
    }
    return createClickButton(
      "preset-choice",
      () => onPick(preset),
      picture,
      createSpan("preset-name", t(labelKey)),
    );
  });

  const element = createPart(
    "preset",
    createPart(
      "preset-panel panel",
      createPart("preset-title", createSpan("", t("ui.preset.title"))),
      createPart("preset-choices", ...buttons),
    ),
  );
  // It opens when the map has loaded, and a finger can be down then.
  ignoreStrayClicks(element);
  return { element };
}
