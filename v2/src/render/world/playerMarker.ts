import {
  CapsuleGeometry,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
} from "three";
import type { Vec } from "../../rules/geom/geom";
import { toWorld } from "../../rules/world/space";
import { PALETTE } from "../palette";

/** How wide and how tall the marker is, in world units. */
const RADIUS = 0.3;
const HEIGHT = 1;

/** A plain shape that stands where the player is, until its sprite is drawn. */
export interface PlayerMarker {
  /** Add it to the map's scene, which then also frees it. */
  readonly object: Object3D;
  /** Places it for a frame, alpha of the way between the last two ticks. */
  place(previous: Vec, current: Vec, alpha: number): void;
}

/**
 * Makes the marker of the player. It casts no shadow, because the renderer keeps
 * the shadows of a scene from frame to frame.
 */
export function createPlayerMarker(): PlayerMarker {
  const geometry = new CapsuleGeometry(RADIUS, HEIGHT - 2 * RADIUS);
  // Its lowest point is where the feet touch the ground.
  geometry.translate(0, HEIGHT / 2, 0);
  const object = new Mesh(
    geometry,
    new MeshLambertMaterial({ color: PALETTE.foxOrange }),
  );
  object.name = "player";

  return {
    object,
    place(previous, current, alpha) {
      const from = toWorld(previous);
      const to = toWorld(current);
      object.position.set(
        MathUtils.lerp(from.x, to.x, alpha),
        MathUtils.lerp(from.y, to.y, alpha),
        MathUtils.lerp(from.z, to.z, alpha),
      );
    },
  };
}
