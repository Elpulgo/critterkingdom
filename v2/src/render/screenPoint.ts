import { type PerspectiveCamera, Vector3 } from "three";
import { Vec } from "../rules/geom/geom";
import type { WorldPoint } from "../rules/world/space";

/**
 * Where a point of the world shows on a canvas of this size: x to the right and
 * y down from its top left corner, in the same unit as its width and height. A
 * point beside the picture gives a place beside the canvas, and one that is not
 * in front of the camera gives undefined. The other way round is pointerRay.
 */
export function screenPoint(
  camera: PerspectiveCamera,
  { x, y, z }: WorldPoint,
  width: number,
  height: number,
): Vec | undefined {
  // The camera may have moved since three.js last drew with it.
  camera.updateMatrixWorld();
  const point = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  // A camera looks along its negative z axis. What is behind it would be
  // projected too, upside down.
  if (point.z >= 0) {
    return undefined;
  }
  point.applyMatrix4(camera.projectionMatrix);
  // three.js counts from -1 to 1, to the right and up.
  return new Vec(((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height);
}
