import type { Store } from "../rules/save/store";
import {
  type LivePreferences,
  loadPreferences,
  MAX_PIXEL_RATIOS,
  type Preferences,
  storePreferences,
} from "../rules/settings/preferences";
import type { PreferenceOverrides } from "./settings";

/** The parts of the running game that the preferences change. */
export interface Switches {
  setMuted(muted: boolean): void;
  setTouchPad(on: boolean): void;
  setPeaceful(on: boolean): void;
  setMaxPixelRatio(maxPixelRatio: number): void;
}

/** The player's preferences while the game runs. None of it ever throws. */
export interface LiveSettings {
  /** What the game runs with now. */
  current(): LivePreferences;
  /**
   * Applies the preferences to these parts of the game, now and after every
   * change. Call it for each part once it exists; earlier ones stay attached.
   */
  attach(switches: Partial<Switches>): void;
  /**
   * Applies what the player chose at once, and stores it. A setting that is the
   * same as in current() keeps its stored value, so what the URL overrides is
   * stored only once the player changes it.
   */
  change(next: LivePreferences): void;
  /**
   * Applies these at once for the rest of the run, without storing them. Each is
   * stored only once the player changes it.
   */
  changeForRun(changes: Partial<LivePreferences>): void;
}

export interface LiveSettingsOptions {
  readonly store: Store;
  /** What the URL sets for this run. */
  readonly overrides?: PreferenceOverrides;
  readonly log?: (message: string) => void;
}

/** Starts from the stored preferences, with the overrides laid over them. */
export function createLiveSettings({
  store,
  overrides = {},
  log = console.warn,
}: LiveSettingsOptions): LiveSettings {
  const loaded = loadPreferences(store);
  if (loaded.error !== undefined) {
    log(`preferences: ${loaded.error}; using the defaults`);
  }
  let stored = loaded.preferences;
  let live = withOverrides(stored, overrides);
  const attached: Partial<Switches>[] = [];

  function apply(switches: Partial<Switches>) {
    switches.setMuted?.(!live.sound);
    switches.setTouchPad?.(live.controls === "pad");
    switches.setPeaceful?.(live.peaceful);
    switches.setMaxPixelRatio?.(live.maxPixelRatio);
  }

  return {
    current: () => live,
    attach(switches) {
      attached.push(switches);
      apply(switches);
    },
    change(next) {
      stored = withChanges(stored, live, next);
      live = next;
      attached.forEach(apply);
      try {
        storePreferences(store, stored);
      } catch (error) {
        log(`preferences: ${error}; the change lasts for this run only`);
      }
    },
    changeForRun(changes) {
      live = { ...live, ...changes };
      attached.forEach(apply);
    },
  };
}

function withOverrides(
  stored: Preferences,
  { touchPad, maxPixelRatio = stored.maxPixelRatio }: PreferenceOverrides,
): LivePreferences {
  const controls =
    touchPad === undefined ? stored.controls : touchPad ? "pad" : "tap";
  return { ...stored, controls, maxPixelRatio };
}

/** The stored preferences, with what differs between before and next. */
function withChanges(
  stored: Preferences,
  before: LivePreferences,
  next: LivePreferences,
): Preferences {
  const changed = (name: keyof LivePreferences) => next[name] !== before[name];
  // Any other cap would make the stored preferences unreadable.
  const chosenRatio = MAX_PIXEL_RATIOS.find((r) => r === next.maxPixelRatio);
  return {
    sound: changed("sound") ? next.sound : stored.sound,
    readAloud: changed("readAloud") ? next.readAloud : stored.readAloud,
    controls: changed("controls") ? next.controls : stored.controls,
    peaceful: changed("peaceful") ? next.peaceful : stored.peaceful,
    maxPixelRatio:
      changed("maxPixelRatio") && chosenRatio !== undefined
        ? chosenRatio
        : stored.maxPixelRatio,
  };
}
