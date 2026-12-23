import type { Vec } from "../geom/geom";
import type { Board } from "./board";
import { cellsRect } from "./collision";
import { centreOf } from "./markerObject";
import type { GameMap } from "./tilemap";

/**
 * How many lights may be on at once. Every light costs time on each pixel it
 * could reach; 4 is a starting value for the check on the tablet.
 */
export const MAX_LIGHTS = 4;

/** How far the light of the critter's lantern reaches, in tiles. */
const LANTERN_RADIUS = 3.5;

/** How far the light of a lit mushroom reaches, in tiles. */
const MUSHROOM_RADIUS = 2.5;

/** Something on a dark map that gives light. */
export interface LightSource {
  /** Where it stands on the floor plan. */
  readonly pos: Vec;
  /** How far its light reaches over the ground, in tiles. */
  readonly radius: number;
  /**
   * The name of its colour: "lantern" for the light the critter carries, or the
   * colour of a mushroom, such as "red".
   */
  readonly color: string;
}

/**
 * Everything that gives light on the map: on a dark map the critter, which
 * stands at playerPos, and then every lit mushroom in layer order. A map that is
 * not dark has no light sources.
 */
export function lightSources(
  map: Pick<GameMap, "dark" | "puzzles">,
  playerPos: Vec,
  board: Pick<Board, "lit">,
): LightSource[] {
  if (!map.dark) {
    return [];
  }
  const mushrooms = map.puzzles.filter(
    ({ kind, objectId }) => kind === "mushroom" && board.lit(objectId),
  );
  return [
    { pos: playerPos, radius: LANTERN_RADIUS, color: "lantern" },
    ...mushrooms.map(({ min, max, colour }) => ({
      pos: centreOf(cellsRect(min, max)),
      radius: MUSHROOM_RADIUS,
      color: colour,
    })),
  ];
}

/**
 * The sources that are on, at most max of them: the first one always, and then
 * the others from the nearest to it outwards. Of two that are equally near, the
 * earlier one goes first.
 */
export function activeLights(
  sources: readonly LightSource[],
  max: number,
): LightSource[] {
  const [first, ...others] = sources;
  if (!first) {
    return [];
  }
  const distance = ({ pos }: LightSource) => pos.sub(first.pos).len();
  // The sort is stable, so equally near sources keep their order.
  others.sort((a, b) => distance(a) - distance(b));
  return [first, ...others].slice(0, max);
}
