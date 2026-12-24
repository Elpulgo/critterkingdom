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

/** Five of these fit beside the backpack button on the narrowest phone. */
const STAR_SIZE = 28;
const STAR_GAP = 3;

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
  /** The row of a boss's stars, top centre; undefined without any stars. */
  readonly bossStars?: Rect;
}

/**
 * Places the HUD in an overlay of the given size, with room for maxPetals
 * petals, at least 1, and for the bossStars stars of a boss that fights. It is
 * made for overlays from 320 by 568 pixels, or 568 by 320, and up to 5 petals and
 * 5 stars; the parts may overlap beyond that.
 *
 * Where the stars do not fit beside the petals, as on a phone in portrait, they
 * are under them, and the tracker makes room by going under the stars.
 */
export function hudLayout(
  size: OverlaySize,
  maxPetals: number,
  bossStars = 0,
): HudLayout {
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
  const stars =
    bossStars > 0 ? starRow(size.width, petals, bossStars) : undefined;
  const starsUnderPetals = stars && stars.min.y >= petals.max.y;
  const tracker = rectAt(
    MARGIN,
    (starsUnderPetals ? stars : petals).max.y + PART_GAP,
    // The slot reaches down beside the two buttons, so it stops before them.
    Math.min(TRACKER_MAX_WIDTH, backpack.min.x - PART_GAP - MARGIN),
    TRACKER_HEIGHT,
  );
  return { petals, paw, backpack, settings, tracker, bossStars: stars };
}

/** A centred row of count stars, beside the petals or else under them. */
function starRow(overlayWidth: number, petals: Rect, count: number): Rect {
  const width = count * (STAR_SIZE + STAR_GAP) - STAR_GAP;
  const left = (overlayWidth - width) / 2;
  const fitsBeside = left >= petals.max.x + PART_GAP;
  const top = fitsBeside ? MARGIN : petals.max.y + PART_GAP;
  return rectAt(left, top, width, STAR_SIZE);
}

function rectAt(
  left: number,
  top: number,
  width: number,
  height: number,
): Rect {
  return new Rect(new Vec(left, top), new Vec(left + width, top + height));
}
