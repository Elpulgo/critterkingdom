import { Spawner } from "../rules/critter/spawner";
import type { Species, TimeOfDay } from "../rules/critter/species";
import type { Facing } from "../rules/entity/facing";
import { Wild } from "../rules/entity/wild";
import { type Rect, Vec } from "../rules/geom/geom";
import type { Rng } from "../rules/random";
import { onGround, type WorldPoint } from "../rules/world/space";
import type { GameMap } from "../rules/world/tilemap";
import { canStand, standingWalls, walkableArea } from "../rules/world/walls";

/**
 * How many random points of a zone are tried for a new critter before giving up
 * until the next tick.
 */
const PLACE_TRIES = 20;

/** How long a critter is cheered, in seconds of game time. */
const CHEER_SECONDS = 1;

/** One wild critter on the map. */
export interface WildCritter {
  /** Identifies this critter for remove and cheer; unique per wildlife. */
  readonly id: number;
  readonly species: Species;
  /** Where the critter is and what it does, and whether it is rare. */
  readonly wild: Wild;
}

/** How a wild critter is drawn in a frame. */
export interface WildCritterState {
  /** The id of the critter. */
  readonly id: number;
  readonly speciesId: string;
  readonly rare: boolean;
  /** Where its feet are when it does not hop, on top of the ground there. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  /** How high above position it is, in world units. */
  readonly hopHeight: number;
  /** Whether it was in the middle of a hop in the last tick. */
  readonly hopping: boolean;
  /** Whether it is being cheered. */
  readonly cheered: boolean;
}

/** The wild critters in the spawn zones of one map. */
export interface Wildlife {
  /** The critters on the map since the last update, zone by zone. */
  critters(): readonly WildCritter[];
  /**
   * Runs one tick, with the player's feet at playerPos: critters come and go as
   * the spawner decides, and those on the map rest, hop and notice the player.
   */
  update(dtSeconds: number, playerPos: Vec): void;
  /**
   * Takes the critter with the id off the map from the next update on. Its zone
   * fills the place again after the zone's respawn time. An unknown id is
   * ignored.
   */
  remove(id: number): void;
  /**
   * Cheers the critter with the id, because it was befriended, for one second of
   * the time given to update. Cheering it again starts that second anew. An
   * unknown id is ignored.
   */
  cheer(id: number): void;
  /**
   * How to draw every critter, alpha of the way between the last two ticks, in
   * the order of critters.
   */
  states(alpha: number): WildCritterState[];
}

export interface WildlifeOptions {
  /** Asked again on every tick. */
  readonly timeOfDay: () => TimeOfDay;
}

/** A critter with how it was a tick ago. */
interface Tracked extends WildCritter {
  before: Moment;
  /** The game time at which its cheer is over. */
  cheeredUntil: number;
}

interface Moment {
  readonly pos: Vec;
  readonly hopHeight: number;
  readonly hopping: boolean;
}

/**
 * The wildlife of one stay on the map: no critters until the first update, and
 * from then on those that rng draws from species for the map's spawn zones. The
 * map's walls stop them. Respawn times count the seconds given to update.
 */
export function createWildlife(
  map: GameMap,
  species: readonly Species[],
  rng: Rng,
  { timeOfDay }: WildlifeOptions,
): Wildlife {
  const walls = standingWalls(map);
  const mapArea = walkableArea(map);
  let gameSeconds = 0;
  const spawner = new Spawner(species, map.spawnZones, rng, () => gameSeconds);
  let critters: readonly Tracked[] = [];

  /** The critters that the spawner has in the zone and that have a place. */
  function crittersIn(zoneId: string, zone: Rect): Tracked[] {
    return spawner.present(zoneId).flatMap(({ id, species, rare }) => {
      const known = critters.find((critter) => critter.id === id);
      if (known) {
        return known;
      }
      const pos = openPointIn(zone);
      if (!pos) {
        return []; // Tried again on the next tick.
      }
      const wild = new Wild(pos, zone, rng);
      wild.walls = walls;
      wild.rare = rare;
      return { id, species, wild, before: momentOf(wild), cheeredUntil: 0 };
    });
  }

  /** A random point of the zone where a critter can stand, if one is found. */
  function openPointIn({ min, max }: Rect): Vec | undefined {
    const size = max.sub(min);
    for (let i = 0; i < PLACE_TRIES; i++) {
      const pos = min.add(new Vec(rng() * size.x, rng() * size.y));
      if (canStand(pos, walls, mapArea)) {
        return pos;
      }
    }
    return undefined;
  }

  return {
    critters: () => critters,
    update(dtSeconds, playerPos) {
      gameSeconds += dtSeconds;
      spawner.update({ timeOfDay: timeOfDay() });
      critters = map.spawnZones.flatMap(({ id, rect }) => crittersIn(id, rect));
      for (const critter of critters) {
        critter.before = momentOf(critter.wild);
        critter.wild.update(dtSeconds, playerPos);
      }
    },
    remove: (id) => spawner.remove(id),
    cheer(id) {
      const critter = critters.find((each) => each.id === id);
      if (critter) {
        critter.cheeredUntil = gameSeconds + CHEER_SECONDS;
      }
    },
    states(alpha) {
      return critters.map(({ id, species, wild, before, cheeredUntil }) => {
        const step = wild.pos.sub(before.pos);
        const climb = wild.hopHeight() - before.hopHeight;
        return {
          id,
          speciesId: species.id,
          rare: wild.rare,
          position: onGround(map, before.pos.add(step.scale(alpha))),
          facing: wild.facing,
          hopHeight: before.hopHeight + climb * alpha,
          // On the tick that ends a hop the critter still comes down.
          hopping: before.hopping,
          cheered: gameSeconds < cheeredUntil,
        };
      });
    },
  };
}

function momentOf(wild: Wild): Moment {
  return {
    pos: wild.pos,
    hopHeight: wild.hopHeight(),
    hopping: wild.state() === "hopping",
  };
}
