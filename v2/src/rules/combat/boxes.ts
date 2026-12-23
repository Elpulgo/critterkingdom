import { Rect, Vec } from "../geom/geom";

/**
 * The part of a sprite's width and height that is trimmed off each side to form
 * its hurt-box, which leaves the middle 60%.
 */
const HURT_BOX_SHRINK = 0.2;

/** How much wider than the stick's reach a swing hits on each side, in world units. */
export const SWING_MARGIN = 0.25;

/**
 * The middle of a sprite's box that counts as being hit, smaller than what is
 * drawn on every side.
 */
export function hurtBox(sprite: Rect): Rect {
  const trim = sprite.max.sub(sprite.min).scale(HURT_BOX_SHRINK);
  return new Rect(sprite.min.add(trim), sprite.max.sub(trim));
}

/**
 * The square that a swing hits which starts at origin and goes along dir with a
 * stick of stickLength world units.
 */
export function swingBox(origin: Vec, dir: Vec, stickLength: number): Rect {
  const centre = origin.add(dir.normalized().scale(stickLength / 2));
  const half = stickLength / 2 + SWING_MARGIN;
  return new Rect(
    new Vec(centre.x - half, centre.y - half),
    new Vec(centre.x + half, centre.y + half),
  );
}

/** Whether the boxes share any point, edges and corners included. */
export function overlap(a: Rect, b: Rect): boolean {
  return (
    a.min.x <= b.max.x &&
    b.min.x <= a.max.x &&
    a.min.y <= b.max.y &&
    b.min.y <= a.max.y
  );
}
