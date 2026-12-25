import { type Rect, Vec } from "../geom/geom";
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
export function groundPoint(ray: Ray): Vec | undefined {
  return pointAtHeight(ray, 0);
}

/** The same for the level plane at this height, which the ray starts above. */
function pointAtHeight(
  { origin, direction }: Ray,
  height: number,
): Vec | undefined {
  if (direction.y >= 0) {
    return undefined;
  }
  const steps = (origin.y - height) / -direction.y;
  return new Vec(
    origin.x + steps * direction.x,
    origin.z + steps * direction.z,
  );
}

/**
 * The target whose tap box the ray hits, or whose area it hits, or the wall
 * under that area; undefined when it hits none. Of several, the one nearest the
 * viewer wins; of equally near ones, the last in the list.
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
  let picked: TapTarget | undefined;
  for (const target of targets) {
    const { pos, area, areaHeight = 0 } = target;
    const hit = area
      ? hitsArea(ray, area, areaHeight)
      : hitsTapBox(ray, pos, stretch);
    if (hit && (!picked || target.pos.y >= picked.pos.y)) {
      picked = target;
    }
  }
  return picked;
}

/** Whether the ray hits the area at this height, or the front of the wall below. */
function hitsArea(ray: Ray, area: Rect, height: number): boolean {
  const top = pointAtHeight(ray, height);
  if (top && area.contains(top)) {
    return true;
  }
  const front = crossing(ray, area.max.y);
  return (
    front.steps >= 0 &&
    front.x >= area.min.x &&
    front.x <= area.max.x &&
    front.height >= 0 &&
    front.height <= height
  );
}

/**
 * Where the ray crosses the upright plane that faces the viewer at this y of the
 * floor plan. A ray along the plane gives no finite numbers.
 */
function crossing({ origin, direction }: Ray, y: number) {
  const steps = (y - origin.z) / direction.z;
  return {
    steps,
    x: origin.x + steps * direction.x,
    height: origin.y + steps * direction.y,
  };
}

/**
 * Whether the ray hits the tap box of a target with these feet: an upright
 * rectangle that faces the viewer, so that a tap on the body counts and not only
 * one on the ground at the feet.
 */
function hitsTapBox(ray: Ray, feet: Vec, stretch: number): boolean {
  // Without finite numbers, the comparisons below cannot all hold.
  const { steps, x, height } = crossing(ray, feet.y);
  return (
    steps >= 0 &&
    Math.abs(x - feet.x) <= TAP_HALF_WIDTH &&
    height >= -TAP_BELOW &&
    height <= TAP_ABOVE * stretch
  );
}
