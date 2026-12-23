import { Vec } from "../geom/geom";
import type { TapTarget } from "../input/commands";
import type { WorldPoint } from "./space";

/** A half-line through the 3D world, such as the line of sight under a tap. */
export interface Ray {
  readonly origin: WorldPoint;
  /** The way it goes from its origin, of any length but zero. */
  readonly direction: WorldPoint;
}

/** How far the tap box of a target reaches to each side of its feet. */
const TAP_HALF_WIDTH = 0.625;
/** How far the tap box of a target reaches above its feet, before stretching. */
const TAP_ABOVE = 1.5;
/** How far the tap box of a target reaches below its feet. */
const TAP_BELOW = 0.125;

/**
 * The point of the floor plan where a ray from above the ground meets it, or
 * undefined for a ray that points level or upwards.
 */
export function groundPoint({ origin, direction }: Ray): Vec | undefined {
  if (direction.y >= 0) {
    return undefined;
  }
  const steps = origin.y / -direction.y;
  return new Vec(
    origin.x + steps * direction.x,
    origin.z + steps * direction.z,
  );
}

/**
 * The target whose tap box the ray hits, or whose area it meets the ground in, or
 * undefined when it hits none. Of
 * several, the one nearest the viewer wins; of equally near ones, the last in
 * the list.
 *
 * The stretch is how many times higher above the feet the tap boxes reach. It is
 * for a viewer who looks down: a target has depth, so its top then shows higher
 * on the upright plane of its box than the target is tall.
 */
export function pickTarget(
  ray: Ray,
  targets: readonly TapTarget[],
  stretch = 1,
): TapTarget | undefined {
  const ground = groundPoint(ray);
  let picked: TapTarget | undefined;
  for (const target of targets) {
    const { pos, area } = target;
    const hit = area
      ? ground !== undefined && area.contains(ground)
      : hitsTapBox(ray, pos, stretch);
    if (hit && (!picked || target.pos.y >= picked.pos.y)) {
      picked = target;
    }
  }
  return picked;
}

/**
 * Whether the ray hits the tap box of a target with these feet: an upright
 * rectangle that faces the viewer, so that a tap on the body counts and not only
 * one on the ground at the feet.
 */
function hitsTapBox(
  { origin, direction }: Ray,
  feet: Vec,
  stretch: number,
): boolean {
  // A ray along the rectangle's plane gives no finite number here, and then the
  // comparisons below cannot all hold.
  const steps = (feet.y - origin.z) / direction.z;
  const aside = origin.x + steps * direction.x - feet.x;
  const height = origin.y + steps * direction.y;
  return (
    steps >= 0 &&
    Math.abs(aside) <= TAP_HALF_WIDTH &&
    height >= -TAP_BELOW &&
    height <= TAP_ABOVE * stretch
  );
}
