import { feetBox } from "../rules/entity/body";
import type { Facing } from "../rules/entity/facing";
import { pickInteractable } from "../rules/entity/interact";
import { Npc } from "../rules/entity/npc";
import { Player } from "../rules/entity/player";
import { type Rect, Vec } from "../rules/geom/geom";
import type { Commands, TapTarget } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import { cellRange, type Grid } from "../rules/world/collision";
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
  /**
   * The villager that paw would talk to now, right in front of the critter.
   * Without one, paw swings the stick. The demo walk hears no paw, so it never
   * has one.
   */
  pawTarget(): TapTarget | undefined;
  /**
   * Runs one tick, in which the critter does what the player asks for. Returns
   * the id of the villager that it starts to talk to on this tick, by paw or by
   * arriving at the villager that was tapped.
   */
  update(dtSeconds: number, commands: Commands): string | undefined;
  /**
   * How to draw everybody, alpha of the way between the last two ticks: the
   * critter first, then the villagers in the order of the map.
   */
  states(alpha: number): ActorState[];
}

export interface ActorsOptions {
  /**
   * Where the critter's feet start, as in a saved game, instead of on the map's
   * default spawn. Ignored when the critter cannot stand there, because the map
   * has changed since or a door that was open is closed again.
   */
  readonly start?: Vec;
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
 * Puts the critter on the start position, or else on the map's default spawn,
 * or in the middle of a map without one, and every villager on its own place.
 * The map's walls stop them all, and rng makes the villagers' choices.
 */
export function createActors(
  map: GameMap,
  rng: Rng,
  { start: wantedStart, demoWalk = false }: ActorsOptions = {},
): Actors {
  const walls = standingWalls(map);
  const mapArea = walkableArea(map);
  const start =
    wantedStart && canStand(wantedStart, walls, mapArea)
      ? wantedStart
      : (map.defaultSpawn() ?? new Vec(map.cols / 2, map.rows / 2));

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

  function pawTarget(): TapTarget | undefined {
    if (demoWalk) {
      return undefined;
    }
    const picked = pickInteractable(
      player.pos,
      player.facing,
      villagers.map(({ pos }) => pos),
    );
    return picked === undefined ? undefined : tapTargets[picked];
  }

  const pointerWalk = new PointerWalk();
  /**
   * Lets the critter walk, talk or swing as the player asks for, and returns
   * the villager that it starts to talk to.
   */
  function obey(commands: Commands): TapTarget | undefined {
    const reached = pointerWalk.steer(player, commands, walls, mapArea);
    if (reached || !commands.paw) {
      return reached;
    }
    const inFront = pawTarget();
    if (inFront) {
      // It would walk on during the conversation, away from the villager.
      player.walkAlong([]);
    } else {
      // Along the way the critter faces.
      player.swing(NOWHERE);
    }
    return inFront;
  }

  return {
    player,
    tapTargets,
    pawTarget,
    update(dtSeconds, commands) {
      previous = everybody.map(({ pos }) => pos);
      let move = NOWHERE;
      let talkTo: TapTarget | undefined;
      if (demoWalk) {
        keepWalkingTheLoop();
      } else {
        talkTo = obey(commands);
        move = commands.move;
      }
      player.update(dtSeconds, move, mapArea);
      villagers.forEach((villager) => villager.update(dtSeconds, player.pos));
      return talkTo?.id;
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

/** Whether the critter's feet box at pos is inside the area and in no wall. */
function canStand(pos: Vec, walls: Grid, area: Rect): boolean {
  if (!area.contains(pos)) {
    return false;
  }
  const { minCol, minRow, maxCol, maxRow } = cellRange(feetBox(pos));
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (walls.solid(col, row)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * How high the ground is under feet at pos. Feet on the line between two rows
 * stand on the upper one, because the feet box lies above them: a critter that
 * walks down against a ledge is not on top of it yet.
 */
function heightUnder(map: GameMap, pos: Vec): number {
  return map.heightAt(Math.floor(pos.x), Math.ceil(pos.y) - 1);
}
