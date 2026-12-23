import type { PerspectiveCamera } from "three";
import { pointerRay } from "../render/pointerRay";
import { uprightStretch } from "../render/sprites/spriteGeometry";
import type { Commands, TapTarget } from "../rules/input/commands";
import type { OverlaySize } from "../rules/ui/hudLayout";
import { groundPoint, pickTarget } from "../rules/world/tapPick";

/**
 * What the camera shows at a point of a canvas of this size: x to the right and
 * y down from its top left corner, in CSS pixels. Undefined where there is no
 * ground. A villager is picked before an enemy that stands in front of it, as paw
 * talks before it swings.
 */
export function pickAt(
  camera: PerspectiveCamera,
  x: number,
  y: number,
  { width, height }: OverlaySize,
  targets: readonly TapTarget[],
): Commands["pointer"] {
  const ray = pointerRay(camera, x, y, width, height);
  const point = groundPoint(ray);
  // The tap boxes are upright planes through the feet. A model also has depth,
  // so to a camera that looks down its top shows higher on that plane than the
  // model is tall. This much taller, the boxes reach the top of every villager in
  // the middle of the picture. Close to its bottom edge, where the camera looks
  // down more steeply, the tip of the tallest can still stick out a little.
  const stretch = uprightStretch(camera.rotation.x);
  const picked = pickTarget(ray, targets, stretch);
  if (picked?.kind !== "enemy") {
    return point && { point, target: picked };
  }
  const villagers = targets.filter(({ kind }) => kind === "villager");
  const target = pickTarget(ray, villagers, stretch) ?? picked;
  return point && { point, target };
}
