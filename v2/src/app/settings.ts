import { isLang, type Lang } from "../rules/i18n/i18n";
import { defaultPreferences } from "../rules/settings/preferences";

/** What a player or developer can change by editing the page's URL. */
export interface Settings {
  /** The most pixels to draw per CSS pixel, in each direction. */
  maxPixelRatio: number;
  /** True when the debug overlay should show. */
  debug: boolean;
  /** True when the critter should walk a loop by itself. */
  demoWalk: boolean;
  /** True when a finger on the left half of the screen steers with a joystick. */
  touchPad: boolean;
  /**
   * Whether an arrow should lead the way to the goal of the top quest; absent
   * when the URL does not say.
   */
  guideArrow?: boolean;
  /**
   * The age preset to play on, which can be one the game does not have; absent
   * when the URL gives none.
   */
  preset?: string;
  /** The language to start in; absent when the URL names none the game has. */
  lang?: Lang;
  /** False when the game should start without the title screen. */
  title: boolean;
}

const LOWEST_MAX_PIXEL_RATIO = 0.5;
const HIGHEST_MAX_PIXEL_RATIO = 3;

/**
 * Reads the settings from the query part of a URL: `?dpr=2` caps the pixel
 * ratio at 2, `?debug` turns the debug overlay on (`?debug=0` does not), and
 * `?pad` turns the joystick on in the same way. `?arrow` turns the guide arrow
 * on and `?arrow=0` turns it off. `?demo=walk` makes the critter walk a loop.
 * `?preset=explorer` and `?preset=little-explorer` choose the age preset.
 * `?lang=sv` and `?lang=en` choose the language. `?title=0` skips the title.
 */
export function readSettings(search: string): Settings {
  const params = new URLSearchParams(search);
  const lang = params.get("lang") ?? "";
  const { touchPad = false, maxPixelRatio = defaultPreferences.maxPixelRatio } =
    readPreferenceOverrides(search);
  return {
    maxPixelRatio,
    debug: isOn(params, "debug"),
    demoWalk: params.get("demo") === "walk",
    touchPad,
    guideArrow: params.has("arrow") ? isOn(params, "arrow") : undefined,
    preset: params.get("preset") || undefined,
    lang: isLang(lang) ? lang : undefined,
    title: params.get("title") !== "0",
  };
}

/** What the URL sets instead of the player's stored preferences, for one run. */
export interface PreferenceOverrides {
  /** Whether the joystick is on; absent without `?pad`. */
  readonly touchPad?: boolean;
  /** The pixel ratio cap; absent unless `?dpr=` gives a number. */
  readonly maxPixelRatio?: number;
}

/** Reads `?pad` and `?dpr=` from the query part of a URL, if they are there. */
export function readPreferenceOverrides(search: string): PreferenceOverrides {
  const params = new URLSearchParams(search);
  return {
    touchPad: params.has("pad") ? isOn(params, "pad") : undefined,
    maxPixelRatio: readMaxPixelRatio(params.get("dpr")),
  };
}

/**
 * The address without `?lang=`, for opening the game in the language of the
 * device settings, which `?lang=` would win over.
 */
export function withoutLang(href: string): string {
  const url = new URL(href);
  if (!url.searchParams.has("lang")) {
    // Deleting would also write "?pad" as "?pad=".
    return href;
  }
  url.searchParams.delete("lang");
  return url.href;
}

function isOn(params: URLSearchParams, name: string): boolean {
  return params.has(name) && params.get(name) !== "0";
}

/** The map the game opens on when neither the URL nor a save names one. */
export const DEFAULT_MAP = "village";

/**
 * Reads which map to open from the query part of a URL: `?map=woods` opens
 * maps/woods.tmj. A name with anything but a-z, 0-9 and _ is ignored. Gives
 * undefined when the URL names no map.
 */
export function readMapOverride(search: string): string | undefined {
  const name = new URLSearchParams(search).get("map") ?? "";
  return /^[a-z0-9_]+$/.test(name) ? name : undefined;
}

/** The map to open for the query part of a URL when there is no save. */
export function readMapName(search: string): string {
  return readMapOverride(search) ?? DEFAULT_MAP;
}

function readMaxPixelRatio(value: string | null): number | undefined {
  // Number("") is 0, but an empty value is no number, just like a missing one.
  const ratio = value ? Number(value) : NaN;
  if (Number.isNaN(ratio)) {
    return undefined;
  }
  return Math.min(
    Math.max(ratio, LOWEST_MAX_PIXEL_RATIO),
    HIGHEST_MAX_PIXEL_RATIO,
  );
}
