import type { Vec } from "../geom/geom";
import type { Step } from "../quest/definition";
import { centreOf } from "../world/markerObject";
import type { ItemSpawn, NpcSpawn, Warp } from "../world/markers";

/** What the atlas knows of one map; each list is in layer order. */
export interface AtlasMap {
  readonly name: string;
  readonly npcs: readonly NpcSpawn[];
  readonly items: readonly ItemSpawn[];
  readonly warps: readonly Warp[];
}

/** Where the player is, and what the running game knows about the maps now. */
export interface Here {
  /** The name of the map the critter is on. */
  readonly map: string;
  /** Where the critter's feet are on that map. */
  readonly player: Vec;
  /**
   * Where a villager is now on that map; undefined when it is not there.
   * Without an answer, a villager of the map is taken to stand at its spawn.
   */
  npcPos?(id: string): Vec | undefined;
  /** Whether an item of the map with this name lies there now. */
  itemShown(map: string, item: ItemSpawn): boolean;
}

/** The villagers, items and warps of the maps, and the ways between the maps. */
export interface Atlas {
  /**
   * The place on the player's map that the step leads to, on the floor plan:
   *
   * - talk and deliver: the villager
   * - collect: the shown item nearest to the player
   * - goto: nothing when the player is already on the map to go to
   *
   * When the goal is only on other maps, it is the middle of the warp that
   * starts the shortest way to the nearest of them; of maps as near, the one
   * given first. Undefined when no way leads to a goal, and always for the other
   * step types, whose goals no map names.
   */
  target(step: Step, here: Here): Vec | undefined;
}

/** The shortest way from one map to another. */
interface Route {
  /** The warp to take first. */
  readonly warp: Warp;
  /** How many warps the whole way takes. */
  readonly length: number;
}

/**
 * An atlas of the maps, each with its own name. A warp to a map that is not
 * among them leads nowhere.
 */
export function createAtlas(maps: readonly AtlasMap[]): Atlas {
  const byName = new Map(maps.map((map) => [map.name, map]));
  const routes = new Map(
    maps.map((map) => [map.name, routesFrom(map, byName)]),
  );

  /** The warp on the map from towards the nearest other map with a goal. */
  function warpTowards(
    from: string,
    hasGoal: (map: AtlasMap) => boolean,
  ): Vec | undefined {
    let nearest: Route | undefined;
    for (const map of maps) {
      const route = routes.get(from)?.get(map.name);
      if (
        route &&
        (!nearest || route.length < nearest.length) &&
        hasGoal(map)
      ) {
        nearest = route;
      }
    }
    return nearest && centreOf(nearest.warp.rect);
  }

  function villager(id: string, here: Here): Vec | undefined {
    const spawnOn = (map?: AtlasMap) => map?.npcs.find((npc) => npc.id === id);
    return (
      here.npcPos?.(id) ??
      spawnOn(byName.get(here.map))?.pos ??
      warpTowards(here.map, (map) => spawnOn(map) !== undefined)
    );
  }

  function item(id: string, here: Here): Vec | undefined {
    const isGoal = (map: string, spawn: ItemSpawn) =>
      spawn.itemId === id && here.itemShown(map, spawn);

    let nearest: Vec | undefined;
    let shortest = Infinity;
    for (const spawn of byName.get(here.map)?.items ?? []) {
      const distance = spawn.pos.sub(here.player).len();
      if (distance < shortest && isGoal(here.map, spawn)) {
        nearest = spawn.pos;
        shortest = distance;
      }
    }
    return (
      nearest ??
      warpTowards(here.map, ({ name, items }) =>
        items.some((spawn) => isGoal(name, spawn)),
      )
    );
  }

  return {
    target(step, here) {
      switch (step.type) {
        case "talk":
        case "deliver":
          return villager(step.npc, here);
        case "collect":
          return item(step.item, here);
        case "goto":
          return warpTowards(here.map, ({ name }) => name === step.target);
        default:
          return undefined;
      }
    },
  };
}

/**
 * The shortest way from the map start to every other map that warps lead to, by
 * the map's name. Of two ways as short, the one through the earlier warp wins.
 */
function routesFrom(
  start: AtlasMap,
  byName: ReadonlyMap<string, AtlasMap>,
): Map<string, Route> {
  const routes = new Map<string, Route>();
  // Breadth first: the loop also visits the maps that are added on the way.
  const reached = [start];
  for (const map of reached) {
    const soFar = routes.get(map.name);
    for (const warp of map.warps) {
      const next = byName.get(warp.targetMap);
      if (next && !reached.includes(next)) {
        routes.set(next.name, {
          warp: soFar?.warp ?? warp,
          length: (soFar?.length ?? 0) + 1,
        });
        reached.push(next);
      }
    }
  }
  return routes;
}
