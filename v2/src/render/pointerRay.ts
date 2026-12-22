import { type PerspectiveCamera, Raycaster, Vector2 } from "three";
import type { Ray } from "../rules/world/tapPick";

/**
 * The line of sight through a point of the canvas: x to the right and y down
 * from its top left corner, in the same unit as its width and height.
 */
export function pointerRay(
  camera: PerspectiveCamera,
  x: number,
  y: number,
  width: number,
  height: number,
): Ray {
  // The camera may have moved since three.js last drew with it.
  camera.updateMatrixWorld();
  // three.js counts from -1 to 1, to the right and up.
  const point = new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2);
  const raycaster = new Raycaster();
  raycaster.setFromCamera(point, camera);
  return raycaster.ray;
}
