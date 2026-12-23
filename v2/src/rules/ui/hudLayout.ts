import { Rect, Vec } from "../geom/geom";

// All sizes are CSS pixels, the same on every screen.

/** The smallest width and height of anything to tap. */
export const MIN_TOUCH_TARGET = 64;

/** Between the edges of the overlay and the petals, tracker and backpack. */
const MARGIN = 12;
/** Between two parts, so they never touch. */
export const PART_GAP = 8;

const PETAL_SIZE = 32;
const PETAL_GAP = 4;

const PAW_SIZE = 96;
/** Between the paw button and the edges of the overlay, as in v1. */
const PAW_MARGIN = 28;

const TRACKER_MAX_WIDTH = 240;
const TRACKER_HEIGHT = 64;

/** The size of the overlay, inside the safe area. */
export interface OverlaySize {
  readonly width: number;
  readonly height: number;
}

/** Where the parts of the HUD go, from the top left corner of the overlay. */
export interface HudLayout {
  /** The row of petals, top left. */
  readonly petals: Rect;
  /** The big paw button, bottom right. */
  readonly paw: Rect;
  /** The backpack button, top right. */
  readonly backpack: Rect;
  /** The gear that opens the settings, under the backpack button. */
  readonly settings: Rect;
  /** The slot for the quest tracker, under the petals. */
  readonly tracker: Rect;
}

/**
 * Places the HUD in an overlay of the given size, with room for maxPetals
 * petals, at least 1. It is made for overlays from 320 by 568 pixels, or 568
 * by 320, and up to 5 petals; the parts may overlap beyond that.
 */
export function hudLayout(size: OverlaySize, maxPetals: number): HudLayout {
  const petals = rectAt(
    MARGIN,
    MARGIN,
    maxPetals * (PETAL_SIZE + PETAL_GAP) - PETAL_GAP,
    PETAL_SIZE,
  );
  const paw = rectAt(
    size.width - PAW_MARGIN - PAW_SIZE,
    size.height - PAW_MARGIN - PAW_SIZE,
    PAW_SIZE,
    PAW_SIZE,
  );
  const backpack = rectAt(
    size.width - MARGIN - MIN_TOUCH_TARGET,
    MARGIN,
    MIN_TOUCH_TARGET,
    MIN_TOUCH_TARGET,
  );
  const settings = rectAt(
    backpack.min.x,
    backpack.max.y + PART_GAP,
    MIN_TOUCH_TARGET,
    MIN_TOUCH_TARGET,
  );
  const tracker = rectAt(
    MARGIN,
    petals.max.y + PART_GAP,
    // The slot reaches down beside the two buttons, so it stops before them.
    Math.min(TRACKER_MAX_WIDTH, backpack.min.x - PART_GAP - MARGIN),
    TRACKER_HEIGHT,
  );
  return { petals, paw, backpack, settings, tracker };
}

function rectAt(
  left: number,
  top: number,
  width: number,
  height: number,
): Rect {
  return new Rect(new Vec(left, top), new Vec(left + width, top + height));
}
