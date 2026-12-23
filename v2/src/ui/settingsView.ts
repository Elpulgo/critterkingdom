import type { Lang } from "../rules/i18n/i18n";
import {
  type LivePreferences,
  MAX_PIXEL_RATIOS,
} from "../rules/settings/preferences";
import {
  closeOnEscape,
  createClickButton,
  createPart,
  createPicture,
  createSpan,
  iconUrl,
} from "./parts";
import type { GameScreen } from "./screens";
import type { AssetUrl } from "./theme";

const LANGUAGES: readonly Lang[] = ["sv", "en"];

export interface SettingsViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** The language that the game runs in, whose flag is marked. */
  lang: Lang;
  /** Called with all the preferences when the player changes one of them. */
  onChange: (next: LivePreferences) => void;
  /** Called with the language whose flag the player presses. */
  onLang: (lang: Lang) => void;
  /**
   * Called when the player presses the close button, Esc or the screen outside
   * the panel. The view does not take itself off the screen.
   */
  onClose: () => void;
}

/** The screen where the player changes the preferences and the language. */
export interface SettingsView extends GameScreen {
  /** Shows these preferences; call it before opening and on every change. */
  show(preferences: LivePreferences): void;
}

/** A button, and whether these preferences press it in. */
interface Option {
  readonly button: HTMLButtonElement;
  isPressed(preferences: LivePreferences): boolean;
}

/**
 * Makes the settings screen: a panel with a picture button for each switch, the
 * caps on the pixel ratio, a flag for each language and a close button. It only
 * reports what is chosen. Its element fills the screens layer, so that a tap
 * outside the panel counts. Its buttons change nothing before the first show.
 */
export function createSettingsView({
  url,
  t,
  lang,
  onChange,
  onLang,
  onClose,
}: SettingsViewOptions): SettingsView {
  let shown: LivePreferences | undefined;

  /** Reports the preferences on the screen with this change to them. */
  function change(edit: (now: LivePreferences) => Partial<LivePreferences>) {
    if (shown) {
      onChange({ ...shown, ...edit(shown) });
    }
  }

  function createIcon(icon: string): HTMLImageElement {
    const picture = createPicture("settings-picture");
    picture.src = iconUrl(url, icon);
    return picture;
  }

  function createSwitch(
    name: "sound" | "readAloud" | "peaceful",
    labelKey: string,
    icon: string,
  ): Option {
    const button = createClickButton(
      "settings-switch settings-on-off",
      () => change((now) => ({ [name]: !now[name] })),
      createIcon(icon),
    );
    button.setAttribute("aria-label", t(labelKey));
    return { button, isPressed: (preferences) => preferences[name] };
  }

  /** Neither choice is "off", so the picture shows the one in use, as in v1. */
  function createControlsSwitch(): Option {
    const ring = createPicture("settings-picture");
    ring.src = url("sprites/ui/joystick_ring.png");
    const knob = createPicture("settings-knob");
    knob.src = url("sprites/ui/joystick_knob.png");
    const joystick = createSpan("settings-pad");
    joystick.append(ring, knob);
    const footsteps = createSpan("settings-tap");
    footsteps.append(createIcon("footsteps"));

    const button = createClickButton(
      "settings-switch settings-controls",
      () =>
        change(({ controls }) => ({
          controls: controls === "pad" ? "tap" : "pad",
        })),
      joystick,
      footsteps,
    );
    button.setAttribute("aria-label", t("ui.settings.joystick"));
    return { button, isPressed: ({ controls }) => controls === "pad" };
  }

  const switches = [
    createSwitch("sound", "ui.settings.sound", "speaker"),
    createSwitch("readAloud", "ui.settings.read_aloud", "speech"),
    createControlsSwitch(),
    createSwitch("peaceful", "ui.settings.peaceful", "zzz"),
  ];
  const ratios = MAX_PIXEL_RATIOS.map((maxPixelRatio): Option => ({
    button: createClickButton(
      "settings-choice",
      () => change(() => ({ maxPixelRatio })),
      createSpan("", `${maxPixelRatio.toLocaleString(lang)}×`),
    ),
    isPressed: (preferences) => preferences.maxPixelRatio === maxPixelRatio,
  }));
  const flags = LANGUAGES.map((choice): Option => {
    const button = createClickButton(
      "settings-choice",
      () => onLang(choice),
      createIcon(`flag_${choice}`),
    );
    button.setAttribute("aria-label", t(`ui.settings.lang.${choice}`));
    return { button, isPressed: () => choice === lang };
  });
  const buttonsOf = (options: readonly Option[]) =>
    options.map(({ button }) => button);

  const close = createClickButton(
    "settings-close",
    onClose,
    createSpan("dialogue-icon dialogue-cross"),
  );
  close.setAttribute("aria-label", t("ui.settings.close"));

  const panel = createPart(
    "settings-panel panel",
    createPart(
      "settings-header",
      createSpan("settings-title", t("ui.settings.title")),
      close,
    ),
    createPart(
      "settings-body",
      createPart("settings-switches", ...buttonsOf(switches)),
      createPart(
        "settings-sharpness",
        createSpan("", t("ui.settings.sharpness")),
        createPart("settings-choices", ...buttonsOf(ratios)),
      ),
      createPart("settings-choices", ...buttonsOf(flags)),
    ),
  );
  const element = createPart("settings", panel);

  // Not when the finger goes down: its click would press what is under the
  // screen, such as a save slot of the title.
  element.addEventListener("click", ({ target }) => {
    if (!panel.contains(target as Node)) {
      onClose();
    }
  });
  closeOnEscape(element, onClose);

  return {
    element,
    show(preferences) {
      shown = preferences;
      for (const { button, isPressed } of [...switches, ...ratios, ...flags]) {
        button.setAttribute("aria-pressed", String(isPressed(preferences)));
      }
    },
  };
}
