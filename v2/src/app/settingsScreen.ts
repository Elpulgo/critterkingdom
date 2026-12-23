import type { Lang } from "../rules/i18n/i18n";
import { readSettings, writeSettings } from "../rules/save/settings";
import type { Store } from "../rules/save/store";
import type { LivePreferences } from "../rules/settings/preferences";
import type { Screens } from "../ui/screens";
import type { SettingsView } from "../ui/settingsView";
import type { LiveSettings } from "./liveSettings";

export interface SettingsScreenOptions {
  /** Keeps the language, in the device settings. */
  readonly store: Store;
  /** Applies and keeps the other choices. */
  readonly liveSettings: LiveSettings;
  /** The language that the game runs in. */
  readonly lang: Lang;
  readonly screens: Pick<Screens, "show">;
  readonly view: SettingsView;
  /** Shows again what the player opened the settings from. */
  readonly leave: () => void;
  /** Saves the game that is running; left out when there is none. */
  readonly saveGame?: () => void;
  /** Loads the page again, in the language of the device settings. */
  readonly reload: () => void;
  readonly log?: (message: string) => void;
}

/** The settings, opened with the gear on the title or on the HUD. */
export interface SettingsScreen {
  open(): void;
  /** Closes the screen; what was changed is already applied. */
  close(): void;
  isOpen(): boolean;
  /** Applies and stores what the player changed, and shows it. */
  change(next: LivePreferences): void;
  /**
   * Stores the language for the next start, and starts again in it unless the
   * game runs in it already: all texts are loaded in one language at the start.
   */
  chooseLang(lang: Lang): void;
}

export function createSettingsScreen({
  store,
  liveSettings,
  lang: runningLang,
  screens,
  view,
  leave,
  saveGame,
  reload,
  log = console.warn,
}: SettingsScreenOptions): SettingsScreen {
  let open = false;

  return {
    open() {
      open = true;
      view.show(liveSettings.current());
      screens.show(view);
    },
    close() {
      open = false;
      leave();
    },
    isOpen: () => open,
    change(next) {
      liveSettings.change(next);
      view.show(liveSettings.current());
    },
    chooseLang(lang) {
      try {
        // Read again, because starting a game changes the last slot.
        const { lastSlot } = readSettings(store).settings;
        writeSettings(store, { lang, lastSlot });
      } catch (error) {
        // A reload would only open the game in the same language again.
        log(`device settings: ${error}; the language stays ${runningLang}`);
        return;
      }
      if (lang !== runningLang) {
        saveGame?.();
        reload();
      }
    },
  };
}
