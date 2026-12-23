import type { Vec } from "../rules/geom/geom";
import type { Warp } from "../rules/world/markers";
import type { GameMap } from "../rules/world/tilemap";
import { Fade } from "../rules/world/transition";

/** What a map needs to be entered: at least its floor plan. */
export interface LoadedMap {
  readonly map: GameMap;
}

export interface TravelOptions<Loaded extends LoadedMap> {
  /** Loads the map with this name and everything that it is drawn with. */
  load: (mapName: string) => Promise<Loaded>;
  /**
   * Replaces the map that is left by the loaded one, with the critter on spawn,
   * or next to it when there is no room on it. The picture is fully covered then.
   */
  enter: (loaded: Loaded, mapName: string, spawn: Vec) => void;
  /** The critter is on the map with this name now. Not called for the first. */
  onArrived: (mapName: string) => void;
  /**
   * The track to play from now on, or "" for none: that of the first map, and
   * then of every map entered, also when it is the one that plays already.
   */
  setMusic: (track: string) => void;
  /**
   * The map that a warp leads to cannot be entered; the error names it. The
   * travel then stays under way, with the picture covered.
   */
  onError: (error: Error) => void;
}

/** Takes the critter to another map when it walks into a warp. */
export interface Travel {
  /**
   * Runs one tick, with the map that the critter is on and its feet there. Call
   * it after the critter has moved.
   */
  update(dtSeconds: number, map: GameMap, feet: Vec): void;
  /**
   * Whether the critter is leaving: from the tick its feet are in a warp until
   * the next map is entered. The critter must stand still then: give the world
   * no commands, and stop the walk that brought it here.
   */
  underWay(): boolean;
  /** How opaque the flat colour over the picture is now, from 0 to 1. */
  opacity(): number;
}

/** Where a warp leads, once its map is loaded. */
interface Arrival<Loaded> {
  readonly loaded: Loaded;
  readonly mapName: string;
  readonly spawn: Vec;
}

/**
 * Makes the travel between maps. The picture fades out while the next map loads,
 * stays covered until that is done, and fades in again on the new map.
 */
export function createTravel<Loaded extends LoadedMap>({
  load,
  enter,
  onArrived,
  setMusic,
  onError,
}: TravelOptions<Loaded>): Travel {
  const fade = new Fade();
  let leaving = false;
  /** Set while leaving, as soon as the next map is loaded. */
  let arrival: Arrival<Loaded> | undefined;
  let musicStarted = false;

  async function follow(warp: Warp) {
    try {
      arrival = await resolveWarp(load, warp);
    } catch (error) {
      onError(warpError(warp, error));
    }
  }

  function arrive({ loaded, mapName, spawn }: Arrival<Loaded>) {
    enter(loaded, mapName, spawn);
    leaving = false;
    arrival = undefined;
    fade.ready();
    onArrived(mapName);
    setMusic(loaded.map.music);
  }

  return {
    update(dtSeconds, map, feet) {
      if (!musicStarted) {
        musicStarted = true;
        setMusic(map.music);
      }
      const warp = leaving ? undefined : map.warpAt(feet);
      if (warp) {
        leaving = true;
        fade.start();
        void follow(warp);
      }
      fade.update(dtSeconds);
      if (arrival && fade.covered()) {
        arrive(arrival);
      }
    },
    underWay: () => leaving,
    opacity: () => fade.opacity(),
  };
}

/** Rejects when the target map cannot be loaded or has no such spawn. */
async function resolveWarp<Loaded extends LoadedMap>(
  load: (mapName: string) => Promise<Loaded>,
  { targetMap, targetSpawn }: Warp,
): Promise<Arrival<Loaded>> {
  const loaded = await load(targetMap);
  const spawn = loaded.map.spawn(targetSpawn);
  if (!spawn) {
    throw new Error(`no player_spawn named "${targetSpawn}"`);
  }
  return { loaded, mapName: targetMap, spawn };
}

function warpError({ targetMap }: Warp, cause: unknown): Error {
  const reason = cause instanceof Error ? cause.message : String(cause);
  return new Error(`warp to map "${targetMap}": ${reason}`, { cause });
}
