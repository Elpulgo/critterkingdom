import { Fields } from "../content/fields";
import { SaveError, asSaveError } from "../save/save";
import type { Store } from "../save/store";

/** The store key the preferences are kept under, the same as in v1. */
export const PREFERENCES_KEY = "preferences";

/** The caps on the pixel ratio to choose between, lowest first. */
export const MAX_PIXEL_RATIOS = [1, 1.5, 2] as const;

export type MaxPixelRatio = (typeof MAX_PIXEL_RATIOS)[number];

/**
 * How the critter is steered on a touch screen: "tap" walks it to where a
 * finger points, "pad" steers it with the joystick.
 */
export type Controls = "tap" | "pad";

/** The player's choices for this device, shared by all save slots. */
export interface Preferences {
  /** Whether music and sound effects play. */
  readonly sound: boolean;
  /** Whether texts are read aloud. */
  readonly readAloud: boolean;
  readonly controls: Controls;
  /** Whether every enemy sleeps. */
  readonly peaceful: boolean;
  /** The most pixels to draw per CSS pixel, across and down. */
  readonly maxPixelRatio: MaxPixelRatio;
}

/**
 * The preferences that the game runs with. They differ from the stored ones in
 * what the URL overrides, and it can ask for a pixel ratio cap that is not one
 * of the player's choices.
 */
export interface LivePreferences extends Omit<Preferences, "maxPixelRatio"> {
  readonly maxPixelRatio: number;
}

/** The preferences of a device where nothing has been changed. */
export const defaultPreferences: Preferences = {
  sound: true,
  readAloud: true,
  controls: "tap",
  peaceful: false,
  // Sharper than this costs a tablet a lot of fill rate for little gain.
  maxPixelRatio: 1.5,
};

/**
 * Loads the preferences; the defaults when none are stored. A field that is
 * missing keeps its default, so data from before a preference existed, such as
 * v1's, still loads. When they cannot be read, gives the defaults and an error
 * to log: a SaveError with code "corrupt", or the store's own failure. Never
 * throws and never writes.
 */
export function loadPreferences(store: Store): {
  readonly preferences: Preferences;
  readonly error?: unknown;
} {
  try {
    return { preferences: decode(store.load(PREFERENCES_KEY)) };
  } catch (error) {
    if (error instanceof SaveError && error.code === "not-found") {
      return { preferences: defaultPreferences };
    }
    return { preferences: defaultPreferences, error };
  }
}

/** Stores the preferences. Throws what the store's save throws. */
export function storePreferences(store: Store, p: Preferences): void {
  store.save(PREFERENCES_KEY, JSON.stringify(p));
}

function decode(text: string): Preferences {
  try {
    const fields = new Fields(JSON.parse(text), "preferences");
    const flag = (name: "sound" | "readAloud" | "peaceful") =>
      fields.has(name) ? fields.flag(name) : defaultPreferences[name];
    return {
      sound: flag("sound"),
      readAloud: flag("readAloud"),
      controls: controlsOf(fields),
      peaceful: flag("peaceful"),
      maxPixelRatio: maxPixelRatioOf(fields),
    };
  } catch (error) {
    throw asSaveError(error, "corrupt preferences");
  }
}

function controlsOf(fields: Fields): Controls {
  if (!fields.has("controls")) {
    return defaultPreferences.controls;
  }
  const controls = fields.text("controls");
  if (controls !== "tap" && controls !== "pad") {
    throw new Error(`preferences: unknown controls "${controls}"`);
  }
  return controls;
}

function maxPixelRatioOf(fields: Fields): MaxPixelRatio {
  if (!fields.has("maxPixelRatio")) {
    return defaultPreferences.maxPixelRatio;
  }
  const stored = fields.number("maxPixelRatio");
  const ratio = MAX_PIXEL_RATIOS.find((choice) => choice === stored);
  if (ratio === undefined) {
    throw new Error(
      `preferences: max pixel ratio ${stored} is not one of ${MAX_PIXEL_RATIOS.join(", ")}`,
    );
  }
  return ratio;
}
