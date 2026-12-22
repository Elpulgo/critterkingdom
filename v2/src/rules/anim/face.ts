import { Vec } from "../geom/geom";
import { BLINK_CLOSED_SCALE_Y } from "./motion";
import { applyPose } from "./pose";
import type { PartPose } from "./pose";

/** The expression a character shows. */
export type Face = "default" | "happy" | "closed";

/**
 * The parts to draw for the face, in the same order. A part sheet holds the
 * eyes and mouths of every face as parts of their own, so all but one of each
 * are left out. A sheet without closed eyes shuts its open ones as a blink
 * does, and one without a happy mouth keeps its usual mouth.
 */
export function visibleParts(
  poses: readonly PartPose[],
  face: Face,
): PartPose[] {
  const names = new Set(poses.map(({ name }) => name));
  const hasClosedEyes = names.has("eyes_closed");
  const visible = poses.filter(({ name }) => {
    switch (name) {
      case "eyes_happy":
        return false;
      case "eyes_closed":
        return face === "closed";
      case "eyes":
        return face !== "closed" || !hasClosedEyes;
      case "mouth_happy":
        return face === "happy";
      case "mouth":
        return face !== "happy" || !names.has("mouth_happy");
      case "brows":
        return face === "default";
      default:
        return true;
    }
  });
  // Eyes still open on a closed face have no closed drawing to take over.
  return face === "closed" ? visible.map(shutEyes) : visible;
}

function shutEyes(pose: PartPose): PartPose {
  return pose.name === "eyes"
    ? { ...pose, scaleY: pose.scaleY * BLINK_CLOSED_SCALE_Y }
    : pose;
}

/**
 * The y of the highest point of the posed parts, in world pixels from the feet:
 * negative above them, and 0 when no part rises above them. Closed and happy
 * eyes are left out, as they are not drawn on most faces.
 */
export function posedTop(poses: readonly PartPose[]): number {
  const corners = poses
    .filter(({ name }) => name !== "eyes_closed" && name !== "eyes_happy")
    .flatMap((pose) => {
      const { min, max } = pose.box;
      return [min, max, new Vec(min.x, max.y), new Vec(max.x, min.y)].map(
        (corner) => applyPose(pose, corner).y,
      );
    });
  return Math.min(0, ...corners);
}
