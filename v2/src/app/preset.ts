import type { Preset } from "../rules/combat/enemies";
import { profileFor } from "../rules/preset/preset";
import type { GameScreen, Screens } from "../ui/screens";
import type { LiveSettings } from "./liveSettings";
import type { Saving } from "./save/saving";

/**
 * The age preset that a start plays on: the one the URL names, else the one
 * saved in the slot. The URL's plays as Explorer when the game does not know it.
 * Undefined when the player must be asked, which is also when the slot holds one
 * that the game does not know. An empty text counts as none.
 */
export function choosePreset(
  option: string | undefined,
  saved: string,
  log: (message: string) => void = console.warn,
): Preset | undefined {
  if (option) {
    if (isPreset(option)) {
      return option;
    }
    log(`preset: the URL's "${option}" is not a preset; playing on explorer`);
    return "explorer";
  }
  if (isPreset(saved)) {
    return saved;
  }
  if (saved !== "") {
    log(`preset: the saved "${saved}" is not a preset; asking for one`);
  }
  return undefined;
}

function isPreset(text: string): text is Preset {
  return text === "explorer" || text === "little-explorer";
}

export interface AgePresetOptions {
  /** The preset that the URL names, if any. */
  readonly option?: string;
  /** Whether the URL turns the guide arrow on or off, if it does. */
  readonly arrow?: boolean;
  readonly saving: Pick<Saving, "savedPreset" | "usePreset">;
  readonly liveSettings: Pick<LiveSettings, "changeForRun">;
  readonly screens: Pick<Screens, "show" | "hide">;
  /** Asks who is playing; its buttons call pick. */
  readonly picker: GameScreen;
  readonly log?: (message: string) => void;
}

/** The age preset of the game that is running. */
export interface AgePreset {
  /** Applies the preset of this start, or opens the picker to ask for it. */
  start(): void;
  /** Applies what the player picked, and closes the picker. */
  pick(preset: Preset): void;
  /** Whether the picker is open; the world waits until it is not. */
  isAsking(): boolean;
  /** Whether the guide arrow shows the way. */
  showsArrow(): boolean;
}

/**
 * Applies an age preset to the game: the guide arrow, unless the URL decides
 * that, and the controls. The slot holds the preset from its next save on.
 */
export function createAgePreset({
  option,
  arrow,
  saving,
  liveSettings,
  screens,
  picker,
  log = console.warn,
}: AgePresetOptions): AgePreset {
  let asking = false;
  let presetArrow = false;

  function apply(preset: Preset) {
    const { helperArrow, tapToWalk } = profileFor(preset);
    presetArrow = helperArrow;
    if (tapToWalk) {
      // Not stored: the preferences are for every slot on the device.
      liveSettings.changeForRun({ controls: "tap" });
    }
    saving.usePreset(preset);
  }

  return {
    start() {
      const preset = choosePreset(option, saving.savedPreset, log);
      if (preset) {
        apply(preset);
        return;
      }
      asking = true;
      screens.show(picker);
    },
    pick(preset) {
      if (!asking) {
        return;
      }
      asking = false;
      screens.hide();
      apply(preset);
    },
    isAsking: () => asking,
    showsArrow: () => arrow ?? presetArrow,
  };
}
