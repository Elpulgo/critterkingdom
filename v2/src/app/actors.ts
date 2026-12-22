import type { Facing } from "../rules/entity/facing";
import { Npc } from "../rules/entity/npc";
import { Player } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import type { Commands, TapTarget } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import { PointerWalk } from "../rules/world/pointerWalk";
import { toWorld, type WorldPoint } from "../rules/world/space";
import type { GameMap } from "../rules/world/tilemap";
import { standingWalls, walkableArea } from "../rules/world/walls";

/** How one of the actors is drawn in a frame. */
export interface ActorState {
  /** Where its feet are, on top of the ground there. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  /** Whether it moved in the last tick. */
  readonly walking: boolean;
}

/** The critter that the child plays and the villagers of one map. */
export interface Actors {
  readonly player: Player;
  /** Whom a tap can pick: the villagers, wherever they have wandered to. */
  readonly tapTargets: readonly TapTarget[];
  /** Runs one tick, in which the critter does what the player asks for. */
  update(dtSeconds: number, commands: Commands): void;
  /**
   * How to draw everybody, alpha of the way between the last two ticks: the
   * critter first, then the villagers in the order of the map.
   */
  states(alpha: number): ActorState[];
}

export interface ActorsOptions {
  /**
   * Makes the critter walk round and round the place where it arrives, whatever
   * the player asks for.
   */
  readonly demoWalk?: boolean;
}

/**
 * The corners of the demo walk, clockwise from the top right, in world units
 * from the place where the critter arrives.
 */
const DEMO_LOOP: readonly Vec[] = [
  new Vec(2, -1.5),
  new Vec(2, 1.5),
  new Vec(-2, 1.5),
  new Vec(-2, -1.5),
];

const NOWHERE = new Vec(0, 0);

/**
 * Puts the critter on the map's default spawn, or in the middle of a map
 * without one, and every villager on its own place. The map's walls stop them
 * all, and rng makes the villagers' choices.
 */
export function createActors(
  map: GameMap,
  rng: Rng,
  { demoWalk = false }: ActorsOptions = {},
): Actors {
  const walls = standingWalls(map);
  const mapArea = walkableArea(map);
  const start = map.defaultSpawn() ?? new Vec(map.cols / 2, map.rows / 2);

  const player = new Player(start);
  player.walls = walls;
  const villagers = map.npcs.map(({ id, pos, area }) => {
    const villager = new Npc(id, pos, area, rng);
    villager.walls = walls;
    return villager;
  });

  const tapTargets = villagers.map((villager): TapTarget => ({
    id: villager.id,
    kind: "villager",
    get pos() {
      return villager.pos;
    },
  }));

  const everybody = [player, ...villagers];
  /** Where everybody was a tick ago, in the same order. */
  let previous = everybody.map(({ pos }) => pos);

  let corner = 0;
  /**
   * Sends the critter to the next corner whenever it stands still: when it has
   * reached the one before, or when a wall stopped it on the way there.
   */
  function keepWalkingTheLoop() {
    if (!player.target()) {
      player.walkAlong([start.add(DEMO_LOOP[corner])]);
      corner = (corner + 1) % DEMO_LOOP.length;
    }
  }

  const pointerWalk = new PointerWalk();
  /** Does what the player asks for, and returns the direction to walk in. */
  function obey(commands: Commands): Vec {
    pointerWalk.steer(player, commands, walls, mapArea);
    if (commands.paw) {
      // Along the way the critter faces.
      player.swing(NOWHERE);
    }
    return commands.move;
  }

  return {
    player,
    tapTargets,
    update(dtSeconds, commands) {
      previous = everybody.map(({ pos }) => pos);
      let move = NOWHERE;
      if (demoWalk) {
        keepWalkingTheLoop();
      } else {
        move = obey(commands);
      }
      player.update(dtSeconds, move, mapArea);
      villagers.forEach((villager) => villager.update(dtSeconds, player.pos));
    },
    states(alpha) {
      return everybody.map(({ pos, facing }, i) => {
        const step = pos.sub(previous[i]);
        const drawn = previous[i].add(step.scale(alpha));
        return {
          position: toWorld(drawn, heightUnder(map, drawn)),
          facing,
          walking: !step.isZero(),
        };
      });
    },
  };
}

/**
 * How high the ground is under feet at pos. Feet on the line between two rows
 * stand on the upper one, because the feet box lies above them: a critter that
 * walks down against a ledge is not on top of it yet.
 */
function heightUnder(map: GameMap, pos: Vec): number {
  return map.heightAt(Math.floor(pos.x), Math.ceil(pos.y) - 1);
}
