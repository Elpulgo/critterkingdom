import { Rect, Vec } from "../geom/geom";

// The arrow's sizes are CSS pixels, the same on every screen, as in v1.

/** How far the drawn arrow reaches from its centre at most, for avoidRects. */
export const ARROW_RADIUS = 30;
/**
 * The margin for placeArrow: from the edge of the screen to the arrow's centre,
 * and from a target up to the centre of the arrow that hovers above it.
 */
export const ARROW_MARGIN = 48;

/** Where the guide arrow is, and which way it points. */
export interface Arrow {
  /** The centre of the arrow, in the units of the view it was placed in. */
  readonly pos: Vec;
  /**
   * The direction it points, in radians: 0 is right and Math.PI / 2 is down,
   * since y grows downwards.
   */
  readonly angle: number;
  /**
   * Whether it hovers above a target in the view, pointing down, instead of
   * sitting at the edge.
   */
  readonly over: boolean;
}

/**
 * Places the arrow for target in view, both in the same units, such as CSS
 * pixels.
 *
 * It hovers margin above a target in the view, moved sideways where needed to
 * stay margin away from the edges. For a target outside the view it sits where
 * the line from the middle of the view to the target crosses the view inset by
 * margin, and points along that line. So it does for a target too near the top
 * to fit above: it then sits below the target and points up at it.
 *
 * On an axis where the view is no larger than twice margin, the arrow is in the
 * middle.
 */
export function placeArrow(view: Rect, target: Vec, margin: number): Arrow {
  const inset = insetView(view, margin);
  const centre = centreOf(view);
  const d = target.sub(centre);
  const hover = target.sub(new Vec(0, margin));
  // A target in the very middle has no line to follow to the edge. It only
  // fails to fit when the view is too low to inset.
  if (view.contains(target) && (hover.y >= inset.min.y || d.isZero())) {
    return { pos: inset.clamp(hover), angle: Math.PI / 2, over: true };
  }
  // How far along d the inset edge is: the nearer of the side the line leaves
  // through and the top or bottom.
  const half = inset.max.sub(centre);
  const alongX = d.x === 0 ? Infinity : half.x / Math.abs(d.x);
  const alongY = d.y === 0 ? Infinity : half.y / Math.abs(d.y);
  return {
    // Rounding can put it just outside, and then avoidRects would find no way
    // out along that edge.
    pos: inset.clamp(centre.add(d.scale(Math.min(alongX, alongY)))),
    angle: Math.atan2(d.y, d.x),
    over: false,
  };
}

/**
 * Moves an arrow that placeArrow placed for target in view with margin out from
 * under the rectangles of keepOut, such as the parts of the HUD. radius is how
 * far the arrow reaches from its centre.
 *
 * While its centre is less than radius from a rectangle, it moves the shortest
 * way out of it that stays in the view inset by margin; of ways as short, down
 * goes before right, left and up. A moved arrow points straight at the target
 * and no longer hovers. An arrow that is clear of every rectangle, or that has
 * no way out, stays as it is.
 *
 * It leaves one rectangle at a time and does not look ahead, so it can go back
 * and forth between two that are near each other and end under one. Rectangles
 * from joinNear do not have that.
 */
export function avoidRects(
  arrow: Arrow,
  view: Rect,
  target: Vec,
  margin: number,
  radius: number,
  keepOut: readonly Rect[],
): Arrow {
  const inset = insetView(view, margin);
  const reaches = keepOut.map((rect) => rect.inset(-radius));
  let pos = arrow.pos;
  // Each step leaves one rectangle. The limit gives room to walk out of a stack
  // of them, and stops an arrow that goes back and forth between two.
  for (let step = 0; step <= 4 * keepOut.length; step++) {
    const reach = reaches.find((rect) => strictlyInside(rect, pos));
    const exit = reach && shortestExit(reach, pos, inset);
    if (!exit) break;
    pos = exit;
  }
  if (pos === arrow.pos) return arrow;
  const d = target.sub(pos);
  return {
    pos,
    angle: d.isZero() ? arrow.angle : Math.atan2(d.y, d.x),
    over: false,
  };
}

/**
 * Joins rectangles that an arrow reaching radius from its centre cannot pass
 * between, each such group into the one rectangle around it.
 */
export function joinNear(rects: readonly Rect[], radius: number): Rect[] {
  const joined: Rect[] = [];
  for (const rect of rects) {
    let group = rect;
    // Every join makes the group larger, and so maybe near another one.
    for (;;) {
      const reach = group.inset(-2 * radius);
      const near = joined.findIndex((other) => overlap(reach, other));
      if (near < 0) break;
      const [other] = joined.splice(near, 1);
      group = around(group, other);
    }
    joined.push(group);
  }
  return joined;
}

/** Whether the rectangles share more than an edge. */
function overlap(a: Rect, b: Rect): boolean {
  return (
    a.min.x < b.max.x &&
    b.min.x < a.max.x &&
    a.min.y < b.max.y &&
    b.min.y < a.max.y
  );
}

/** The smallest rectangle with both in it. */
function around(a: Rect, b: Rect): Rect {
  return new Rect(
    new Vec(Math.min(a.min.x, b.min.x), Math.min(a.min.y, b.min.y)),
    new Vec(Math.max(a.max.x, b.max.x), Math.max(a.max.y, b.max.y)),
  );
}

/** The nearest point to pos on an edge of rect that is in inset, if any. */
function shortestExit(rect: Rect, pos: Vec, inset: Rect): Vec | undefined {
  const [nearest] = [
    new Vec(pos.x, rect.max.y),
    new Vec(rect.max.x, pos.y),
    new Vec(rect.min.x, pos.y),
    new Vec(pos.x, rect.min.y),
  ]
    .filter((exit) => inset.contains(exit))
    // The sort is stable, so of exits as near the first one stays first.
    .sort((a, b) => a.sub(pos).len() - b.sub(pos).len());
  return nearest;
}

function strictlyInside(rect: Rect, p: Vec): boolean {
  return (
    p.x > rect.min.x && p.x < rect.max.x && p.y > rect.min.y && p.y < rect.max.y
  );
}

function centreOf(rect: Rect): Vec {
  return rect.min.add(rect.max).scale(0.5);
}

/** The view shrunk by margin on every side, never past its middle. */
function insetView(view: Rect, margin: number): Rect {
  const centre = centreOf(view);
  const half = new Vec(
    Math.max(0, view.max.x - centre.x - margin),
    Math.max(0, view.max.y - centre.y - margin),
  );
  return new Rect(centre.sub(half), centre.add(half));
}
