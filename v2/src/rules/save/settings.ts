import { Fields } from "../content/fields";
import { SaveError, asSaveError } from "./save";
import { SLOT_COUNT } from "./slots";
import type { Store } from "./store";

/** The store key the device settings are kept under. */
export const SETTINGS_KEY = "settings";

const SETTINGS_VERSION = 1;

/** Choices that belong to the device rather than to one save slot. */
export interface Settings {
  readonly version: number;
  /** The chosen language code; empty when none has been chosen. */
  readonly lang: string;
  /** The slot played last, 1 to SLOT_COUNT, or 0 for none. */
  readonly lastSlot: number;
}

/** The settings of a device where nothing has been chosen or played. */
export const defaultSettings: Settings = {
  version: SETTINGS_VERSION,
  lang: "",
  lastSlot: 0,
};

/**
 * Loads the device settings; the defaults when none are stored. When they
 * cannot be read, gives the defaults and an error to log: a SaveError with
 * code "corrupt" or "newer-version", or the store's own failure. Never
 * throws and never writes.
 */
export function readSettings(store: Store): {
  readonly settings: Settings;
  readonly error?: unknown;
} {
  try {
    return { settings: decodeSettings(store.load(SETTINGS_KEY)) };
  } catch (error) {
    if (error instanceof SaveError && error.code === "not-found") {
      return { settings: defaultSettings };
    }
    return { settings: defaultSettings, error };
  }
}

/**
 * Stores the device settings at the current version. Throws a SaveError with
 * code "invalid-slot", and writes nothing, when lastSlot is not 0 or a slot.
 */
export function writeSettings(
  store: Store,
  { lang, lastSlot }: Omit<Settings, "version">,
): void {
  if (!isLastSlot(lastSlot)) {
    throw new SaveError("invalid-slot", outOfRange(lastSlot));
  }
  store.save(
    SETTINGS_KEY,
    JSON.stringify({ version: SETTINGS_VERSION, lang, lastSlot }),
  );
}

function decodeSettings(text: string): Settings {
  try {
    const fields = new Fields(JSON.parse(text), "settings");
    const version = fields.wholeNumber("version");
    if (version > SETTINGS_VERSION) {
      throw new SaveError(
        "newer-version",
        `settings have version ${version}, newer than ${SETTINGS_VERSION}`,
      );
    }
    if (version < 1) {
      // Also settings without a version, which reads as 0.
      throw new Error(`settings: invalid version ${version}`);
    }
    const lastSlot = fields.wholeNumber("lastSlot");
    if (!isLastSlot(lastSlot)) {
      throw new Error(outOfRange(lastSlot));
    }
    return { version, lang: fields.text("lang"), lastSlot };
  } catch (error) {
    throw asSaveError(error, "corrupt settings");
  }
}

function isLastSlot(slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot <= SLOT_COUNT;
}

function outOfRange(lastSlot: number): string {
  return `settings: last slot ${lastSlot} not in 0..${SLOT_COUNT}`;
}
