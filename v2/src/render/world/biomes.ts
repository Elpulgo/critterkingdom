import type { GameMap } from "../../rules/world/tilemap";
import { PALETTE, type PaletteColor } from "../palette";
import type { GroundMaterial } from "./terrain";

/** How the light, the air, the sky and the ground of a map look. */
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
  /** The ground materials with a colour of this look's own. */
  readonly ground?: GroundColors;
}

export type GroundColors = Readonly<
  Partial<Record<GroundMaterial, PaletteColor>>
>;

/**
 * The look of the village, and of every biome without an entry of its own. In every
 * biome's look by day, the sun and the hemisphere light together bring flat ground
 * close to its own palette colour: with three.js's Lambert material that takes about
 * π of light.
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
 * The look of a dark map whose biome has no dark look of its own. In every dark
 * look, the hemisphere light is only just strong enough to tell the shapes apart
 * where no lantern or mushroom shines, so a darker ground needs more of it. Its
 * strength is a starting value for the check on the tablet.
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

/** The looks of the biomes on dark maps. None may have a sun. */
const DARK_LOOKS: ReadonlyMap<string, MapLook> = new Map([
  [
    "cave",
    {
      hemisphere: {
        skyColor: PALETTE.paleSlate,
        groundColor: PALETTE.duskIndigo,
        intensity: 1,
      },
      fog: { color: PALETTE.ink, near: 14, far: 40 },
      sky: PALETTE.ink,
      // Blue stone, on which the grey blocks and switches stand out.
      ground: { path: PALETTE.slateBlue, wall: PALETTE.duskIndigo },
    },
  ],
  [
    "grotto",
    {
      hemisphere: {
        skyColor: PALETTE.paleSlate,
        groundColor: PALETTE.deepWaterBlue,
        intensity: 0.7,
      },
      fog: { color: PALETTE.ink, near: 14, far: 40 },
      sky: PALETTE.ink,
      // Damp sand between rocks.
      ground: { path: PALETTE.warmTaupe, wall: PALETTE.slateBlue },
    },
  ],
]);

/** The looks of the biomes on all other maps, by day. */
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
  [
    "meadow",
    {
      sun: { color: PALETTE.cream, intensity: 2.2 },
      hemisphere: {
        skyColor: PALETTE.white,
        groundColor: PALETTE.leafGreen,
        intensity: 1.5,
      },
      fog: { color: PALETTE.cream, near: 16, far: 44 },
      sky: PALETTE.cream,
    },
  ],
  [
    "thicket",
    {
      sun: { color: PALETTE.cream, intensity: 1.8 },
      hemisphere: {
        skyColor: PALETTE.paleSlate,
        groundColor: PALETTE.pineGreen,
        intensity: 1.5,
      },
      fog: { color: PALETTE.deepTeal, near: 11, far: 30 },
      sky: PALETTE.deepTeal,
    },
  ],
  [
    "beach",
    {
      sun: { color: PALETTE.white, intensity: 2.4 },
      hemisphere: {
        skyColor: PALETTE.white,
        groundColor: PALETTE.peach,
        intensity: 1.4,
      },
      // The colour of the water, so the sea seems to go on behind the map.
      fog: { color: PALETTE.pondBlue, near: 16, far: 44 },
      sky: PALETTE.pondBlue,
      ground: { sand: PALETTE.peach },
    },
  ],
  [
    "roots",
    {
      sun: { color: PALETTE.cream, intensity: 1.7 },
      hemisphere: {
        skyColor: PALETTE.cream,
        groundColor: PALETTE.woodBrown,
        intensity: 1.6,
      },
      fog: { color: PALETTE.cocoa, near: 13, far: 34 },
      sky: PALETTE.cocoa,
      // Earth between the roots of the Big Tree.
      ground: { path: PALETTE.woodBrown, wall: PALETTE.barkBrown },
    },
  ],
  [
    "house",
    {
      sun: { color: PALETTE.cream, intensity: 1.9 },
      hemisphere: {
        skyColor: PALETTE.white,
        groundColor: PALETTE.lightTan,
        intensity: 1.7,
      },
      fog: { color: PALETTE.peach, near: 14, far: 40 },
      sky: PALETTE.peach,
      ground: { wall: PALETTE.barkBrown },
    },
  ],
  [
    // The boss rooms, and most of the maps for testing.
    "test",
    {
      sun: { color: PALETTE.white, intensity: 2.1 },
      hemisphere: {
        skyColor: PALETTE.paleSlate,
        groundColor: PALETTE.slateBlue,
        intensity: 1.6,
      },
      fog: { color: PALETTE.slateBlue, near: 14, far: 40 },
      sky: PALETTE.slateBlue,
    },
  ],
]);

/**
 * The look that a map's biome has of its own, on a dark map its dark one, or
 * undefined when it has none; mapLook then falls back.
 */
export function biomeLook(
  map: Pick<GameMap, "biome" | "dark">,
): MapLook | undefined {
  return (map.dark ? DARK_LOOKS : LOOKS).get(map.biome);
}

/**
 * The look of a map: that of its biome, or else DARK_LOOK when the map is dark
 * and DEFAULT_LOOK when it is not.
 */
export function mapLook(map: Pick<GameMap, "biome" | "dark">): MapLook {
  return biomeLook(map) ?? (map.dark ? DARK_LOOK : DEFAULT_LOOK);
}

/**
 * The same place at night: weaker, bluer light in front of a dark sky. Flat
 * ground keeps a third to a half of its light, so that a child still sees the
 * way.
 */
export function nightLook(day: MapLook): MapLook {
  const { sun, hemisphere, fog } = day;
  return {
    ...day,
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
