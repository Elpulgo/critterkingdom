import { Rect, Vec } from "../geom/geom";
import type { PartPose } from "./pose";

/** The part a hat sits on. */
const HEAD = "head";

/**
 * Where a hat of the given size, in world pixels, sits on the posed character:
 * centred across the head's box at rest, with its bottom edge a quarter of its
 * height below the head's top edge, so it rests on the head. The hat takes over
 * the head's pivot, offset, turn, scale, flash and mirroring, so it follows
 * every motion. Undefined for a character without a head.
 *
 * The hat's image is empty: it is not one of the part sheet's.
 */
export function hatPose(
  poses: readonly PartPose[],
  size: Vec,
): PartPose | undefined {
  const head = poses.find(({ name }) => name === HEAD);
  if (!head) {
    return undefined;
  }
  const middle = (head.box.min.x + head.box.max.x) / 2;
  const bottom = head.box.min.y + size.y / 4;
  return {
    ...head,
    name: "hat",
    image: "",
    box: new Rect(
      new Vec(middle - size.x / 2, bottom - size.y),
      new Vec(middle + size.x / 2, bottom),
    ),
  };
}
