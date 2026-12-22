import { Vec } from "../geom/geom";

/**
 * The way a character looks. Characters walk in eight directions but face only
 * four, so every sprite needs four views.
 */
export type Facing = "down" | "up" | "left" | "right";

/** The part-sheet view a character shows, and whether it is drawn mirrored. */
export interface FacingView {
  name: "down" | "up" | "side";
  mirrored: boolean;
}

/**
 * How large the movement along the current facing must stay, relative to the
 * movement across it, for a character to keep that facing. Below 1 it keeps the
 * facing a little past the diagonal, so walking at about 45 degrees does not
 * flicker between two facings.
 */
const KEEP_FACING = 0.75;

const DIRS: Record<Facing, Vec> = {
  down: new Vec(0, 1),
  up: new Vec(0, -1),
  left: new Vec(-1, 0),
  right: new Vec(1, 0),
};

/**
 * Returns the facing of a character that faces facing and moves along move. A
 * diagonal move keeps the current facing when that is one of the two directions
 * involved; otherwise the character faces the larger part of the move, sideways
 * when both parts are equal. A zero move keeps the facing.
 */
export function toward(facing: Facing, move: Vec): Facing {
  return move.isZero() || allows(facing, move) ? facing : facingAlong(move);
}

/** The unit vector a facing points along, with y growing downwards. */
export function dir(facing: Facing): Vec {
  return DIRS[facing];
}

/**
 * The view a character shows. Left and right share the side view: it is drawn
 * facing right and mirrored about the feet for left.
 */
export function view(facing: Facing): FacingView {
  switch (facing) {
    case "left":
      return { name: "side", mirrored: true };
    case "right":
      return { name: "side", mirrored: false };
    default:
      return { name: facing, mirrored: false };
  }
}

/**
 * The view a character shows to a camera turned by cameraYaw radians about the
 * vertical axis, counterclockwise seen from above, as three.js turns things. At
 * yaw 0 the camera looks up the map and the view is that of the facing itself.
 */
export function viewFrom(facing: Facing, cameraYaw: number): FacingView {
  const { x, y } = dir(facing);
  const cos = Math.cos(cameraYaw);
  const sin = Math.sin(cameraYaw);
  // The facing in the camera's picture: x to its right, y towards the viewer.
  const seen = new Vec(x * cos - y * sin, x * sin + y * cos);
  return view(facingAlong(seen));
}

/** The facing towards the larger part of a non-zero move, sideways on a tie. */
export function facingAlong(move: Vec): Facing {
  if (Math.abs(move.x) >= Math.abs(move.y)) {
    return move.x > 0 ? "right" : "left";
  }
  return move.y > 0 ? "down" : "up";
}

/** Whether a character can keep its facing while moving along move. */
function allows(facing: Facing, move: Vec): boolean {
  const sideways = facing === "left" || facing === "right";
  const backwards = facing === "left" || facing === "up";
  const part = sideways ? move.x : move.y;
  const across = sideways ? move.y : move.x;
  const along = backwards ? -part : part;
  return along > 0 && along >= KEEP_FACING * Math.abs(across);
}
