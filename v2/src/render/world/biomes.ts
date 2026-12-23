import type { GameMap } from "../../rules/world/tilemap";
import { PALETTE, type PaletteColor } from "../palette";

/** How the light, the air and the sky of a map look. */
export interface MapLook {
  /** The only light that casts shadows; a dark map has none. */
  readonly sun?: { readonly color: PaletteColor; readonly intensity: number };
  /** The soft light from all around, which also reaches the shadows. */
  readonly hemisphere: {
    /** What falls on a face that looks up. */
    readonly skyColor: PaletteColor;
    /** What falls on a face that looks down. */
    readonly groundColor: PaletteColor;
    readonly intensity: number;
  };
  /** Starts at near and hides everything at far, in units from the camera. */
  readonly fog: {
    readonly color: PaletteColor;
    readonly near: number;
    readonly far: number;
  };
  /** What shows where there is no map. */
  readonly sky: PaletteColor;
}

/**
 * The look of every biome without an entry of its own. In every biome's look by
 * day, the sun and the hemisphere light together bring flat ground close to its own
 * palette colour: with three.js's Lambert material that takes about π of light.
 */
export const DEFAULT_LOOK: MapLook = {
  sun: { color: PALETTE.white, intensity: 2 },
  hemisphere: {
    skyColor: PALETTE.white,
    groundColor: PALETTE.lightTan,
    intensity: 1.5,
  },
  fog: { color: PALETTE.paleSlate, near: 14, far: 40 },
  sky: PALETTE.paleSlate,
};

/**
 * The look of every dark map, whatever its biome. The hemisphere light is only
 * just strong enough to tell the shapes apart where no lantern or mushroom
 * shines. Its strength is a starting value for the check on the tablet.
 */
const DARK_LOOK: MapLook = {
  hemisphere: {
    skyColor: PALETTE.coolGrey,
    groundColor: PALETTE.duskIndigo,
    intensity: 0.6,
  },
  fog: { color: PALETTE.ink, near: 14, far: 40 },
  sky: PALETTE.ink,
};

const LOOKS: ReadonlyMap<string, MapLook> = new Map([
  ["village", DEFAULT_LOOK],
  [
    "woods",
    {
      sun: { color: PALETTE.cream, intensity: 2.2 },
      hemisphere: {
        skyColor: PALETTE.paleSlate,
        groundColor: PALETTE.leafGreen,
        intensity: 1.6,
      },
      fog: { color: PALETTE.pineGreen, near: 12, far: 32 },
      sky: PALETTE.pineGreen,
    },
  ],
]);

/**
 * The look of a map: DARK_LOOK when it is dark, and otherwise the look of its
 * biome, or DEFAULT_LOOK when that has none of its own.
 */
export function mapLook(map: Pick<GameMap, "biome" | "dark">): MapLook {
  return map.dark ? DARK_LOOK : (LOOKS.get(map.biome) ?? DEFAULT_LOOK);
}

/**
 * The same place at night: weaker, bluer light in front of a dark sky. Flat
 * ground keeps a third to a half of its light, so that a child still sees the
 * way.
 */
export function nightLook({ sun, hemisphere, fog }: MapLook): MapLook {
  return {
    sun: sun && { color: PALETTE.paleSlate, intensity: sun.intensity * 0.7 },
    hemisphere: {
      skyColor: PALETTE.coolGrey,
      groundColor: PALETTE.slateBlue,
      intensity: hemisphere.intensity * 0.8,
    },
    fog: { ...fog, color: PALETTE.midnightBlue },
    sky: PALETTE.midnightBlue,
  };
}
