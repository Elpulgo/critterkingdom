import { MathUtils, PerspectiveCamera } from "three";
import type { WorldPoint } from "../../rules/world/space";
import { CAMERA_FOV_DEGREES, type GroundPoint } from "../followCamera";

/** How long the camera takes to come back to where it was. */
export const DRIFT_PERIOD_SECONDS = 60;

/**
 * How far the camera drifts from the middle of its path, in world units: to each
 * side, and towards and away from the critter.
 */
const DRIFT = { aside: 3, along: 1 };

/** How far the middle of the path is from the critter, in world units. */
const DISTANCE = 9;
/** How steeply the camera looks down from the middle of its path. */
const PITCH = MathUtils.degToRad(28);

/** The height that the camera looks at, about the middle of a critter. */
const LOOK_AT_HEIGHT = 0.6;

export interface TitleCamera {
  readonly camera: PerspectiveCamera;
  /** Fits the camera to a canvas of this size. */
  resize(width: number, height: number): void;
  /** Places the camera where it is this long after the title opened. */
  placeAt(seconds: number): void;
}

/**
 * Where the camera is after some seconds: on an ellipse above the ground, on the
 * side of the spot that is towards the viewer.
 */
export function titleCameraPosition(
  spot: GroundPoint,
  seconds: number,
): WorldPoint {
  const angle = (seconds / DRIFT_PERIOD_SECONDS) * 2 * Math.PI;
  return {
    x: spot.x + DRIFT.aside * Math.sin(angle),
    y: LOOK_AT_HEIGHT + DISTANCE * Math.sin(PITCH),
    z: spot.z + DISTANCE * Math.cos(PITCH) + DRIFT.along * Math.cos(angle),
  };
}

/**
 * Creates a camera that drifts slowly round a closed path. It keeps the spot,
 * where the critter stands, in the middle of the picture.
 */
export function createTitleCamera(spot: GroundPoint): TitleCamera {
  const camera = new PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.5, 100);

  function placeAt(seconds: number) {
    const { x, y, z } = titleCameraPosition(spot, seconds);
    camera.position.set(x, y, z);
    camera.lookAt(spot.x, LOOK_AT_HEIGHT, spot.z);
  }
  placeAt(0);

  return {
    camera,
    resize(width, height) {
      // A page that is not shown can have no size, and then nothing to fit to.
      if (width === 0 || height === 0) {
        return;
      }
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    placeAt,
  };
}
