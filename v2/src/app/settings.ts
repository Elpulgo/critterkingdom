import type { Lang } from "../rules/i18n/i18n";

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
  /** True when an arrow should lead the way to the goal of the top quest. */
  guideArrow: boolean;
  /** The language the game starts in. */
  lang: Lang;
}

/** Sharper than this costs a tablet a lot of fill rate for little gain. */
const DEFAULT_MAX_PIXEL_RATIO = 1.5;

const LOWEST_MAX_PIXEL_RATIO = 0.5;
const HIGHEST_MAX_PIXEL_RATIO = 3;

/**
 * Reads the settings from the query part of a URL: `?dpr=2` caps the pixel
 * ratio at 2, `?debug` turns the debug overlay on (`?debug=0` does not), and
 * `?pad` turns the joystick on in the same way. The guide arrow is on unless
 * `?arrow=0` turns it off. `?demo=walk` makes the critter walk a loop.
 * `?lang=en` is for English; anything else is Swedish.
 */
export function readSettings(search: string): Settings {
  const params = new URLSearchParams(search);
  return {
    maxPixelRatio: readMaxPixelRatio(params.get("dpr")),
    debug: isOn(params, "debug"),
    demoWalk: params.get("demo") === "walk",
    touchPad: isOn(params, "pad"),
    guideArrow: params.get("arrow") !== "0",
    lang: params.get("lang") === "en" ? "en" : "sv",
  };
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

function readMaxPixelRatio(value: string | null): number {
  // Number("") is 0, but an empty value is no number, just like a missing one.
  const ratio = value ? Number(value) : NaN;
  if (Number.isNaN(ratio)) {
    return DEFAULT_MAX_PIXEL_RATIO;
  }
  return Math.min(
    Math.max(ratio, LOWEST_MAX_PIXEL_RATIO),
    HIGHEST_MAX_PIXEL_RATIO,
  );
}
