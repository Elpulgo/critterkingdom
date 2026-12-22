import { Rect, Vec } from "../geom/geom";
import type { OverlaySize } from "./hudLayout";

// All sizes are CSS pixels, the same on every screen.

const BUBBLE_SIZE = 48;
/** Between the bubble and the edges of the overlay. */
const BUBBLE_MARGIN = 8;

/**
 * Where the speech bubble goes for a head at this point of an overlay: above the
 * head, or as near to that as it can be with all of it on the screen. It is
 * smaller only in an overlay without room for it.
 */
export function bubbleBox(head: Vec, { width, height }: OverlaySize): Rect {
  const room = Math.min(width, height) - 2 * BUBBLE_MARGIN;
  const size = Math.max(0, Math.min(BUBBLE_SIZE, room));
  // The tail of the bubble is near its bottom left corner.
  const min = new Vec(
    keepInside(head.x - size * 0.3, width - size),
    keepInside(head.y - size * 0.9, height - size),
  );
  return new Rect(min, min.add(new Vec(size, size)));
}

/** Keeps a left or top edge the margin away from 0 and from end. */
function keepInside(edge: number, end: number): number {
  return Math.max(BUBBLE_MARGIN, Math.min(edge, end - BUBBLE_MARGIN));
}
