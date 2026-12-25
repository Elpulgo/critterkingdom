import { lightsTheDark, type Species } from "../critter/species";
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

/** How far the light over a boss reaches, in tiles. */
const BOSS_RADIUS = 5;

/** How far the light of a companion that lights the dark reaches, in tiles. */
const COMPANION_RADIUS = 2.5;

/** The name of the colour of the light over a boss. */
export const BOSS_LIGHT = "boss";

/** The name of the colour of the light of a companion. */
export const COMPANION_LIGHT = "companion";

/** Something on a dark map that gives light. */
export interface LightSource {
  /** Where it stands on the floor plan. */
  readonly pos: Vec;
  /** How far its light reaches over the ground, in tiles. */
  readonly radius: number;
  /**
   * The name of its colour: "lantern" for the light the critter carries,
   * BOSS_LIGHT for the one over a boss, COMPANION_LIGHT for that of the companion,
   * or the colour of a mushroom, such as "red".
   */
  readonly color: string;
}

/** A boss as far as its light goes. */
export interface LitBoss {
  /** Where its feet are on the floor plan. */
  readonly pos: Vec;
  /** Whether it has been fed. A friend needs no arena, so it gives no light. */
  readonly friend: boolean;
}

/** The companion as far as its light goes. */
export interface LitCompanion {
  /** Where its feet are on the floor plan. */
  readonly pos: Vec;
  /** Its species, whose ability says whether it gives light. */
  readonly species: Pick<Species, "ability">;
}

/**
 * Everything that gives light on the map: on a dark map the critter, which
 * stands at playerPos, then every boss that fights or is hungry, in the order
 * given, then the companion if it lights the dark, and then every lit mushroom in
 * layer order. A map that is not dark has no light sources.
 */
export function lightSources(
  map: Pick<GameMap, "dark" | "puzzles">,
  playerPos: Vec,
  board: Pick<Board, "lit">,
  bosses: readonly LitBoss[] = [],
  companion?: LitCompanion,
): LightSource[] {
  if (!map.dark) {
    return [];
  }
  const mushrooms = map.puzzles.filter(
    ({ kind, objectId }) => kind === "mushroom" && board.lit(objectId),
  );
  return [
    { pos: playerPos, radius: LANTERN_RADIUS, color: "lantern" },
    ...bosses
      .filter(({ friend }) => !friend)
      .map(({ pos }) => ({ pos, radius: BOSS_RADIUS, color: BOSS_LIGHT })),
    ...(companion && lightsTheDark(companion.species)
      ? [
          {
            pos: companion.pos,
            radius: COMPANION_RADIUS,
            color: COMPANION_LIGHT,
          },
        ]
      : []),
    ...mushrooms.map(({ min, max, colour }) => ({
      pos: centreOf(cellsRect(min, max)),
      radius: MUSHROOM_RADIUS,
      color: colour,
    })),
  ];
}

/**
 * The sources that are on, at most max of them: the first one always, then those
 * over a boss, and then the others. The bosses and the others each go from the
 * nearest to the first one outwards. Of two that are equally near, the earlier one
 * goes first.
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
  const afterBosses = ({ color }: LightSource) => Number(color !== BOSS_LIGHT);
  // The sort is stable, so equally near sources keep their order.
  others.sort(
    (a, b) => afterBosses(a) - afterBosses(b) || distance(a) - distance(b),
  );
  return [first, ...others].slice(0, max);
}
