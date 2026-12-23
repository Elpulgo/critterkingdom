import type { Drop } from "../rules/combat/drops";
import { feetBox } from "../rules/entity/body";
import type { Facing } from "../rules/entity/facing";
import { PICKUP_REACH, pickInteractable } from "../rules/entity/interact";
import { Npc } from "../rules/entity/npc";
import { Player } from "../rules/entity/player";
import { type Rect, Vec } from "../rules/geom/geom";
import type { Commands, TapTarget } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import { cellRange, type Grid } from "../rules/world/collision";
import type { ItemSpawn } from "../rules/world/markers";
import { PointerWalk } from "../rules/world/pointerWalk";
import { createPots, potCentre } from "../rules/world/pots";
import type { PuzzlePiece } from "../rules/world/puzzle";
import { standNear } from "../rules/world/route";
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
  /**
   * What a tap can pick: the villagers in the order of the map, wherever they
   * have wandered to, then the pots that still stand, and after them the items
   * that lie there now. What a lifted pot left is one of those items, a heart too.
   * Last come the wall slots, when there is an onWallSlot.
   */
  readonly tapTargets: readonly TapTarget[];
  /** Whether the pot with this object id has not been lifted. */
  potStands(objectId: number): boolean;
  /**
   * What the lifted pot with this object id left, "heart" or the id of an item,
   * for as long as it lies on the pot's cell; otherwise undefined.
   */
  leftByPot(objectId: number): string | undefined;
  /**
   * The villager that paw would talk to now, right in front of the critter.
   * Without one, paw picks up the item in front, or else lifts the pot in front,
   * or else reports the wall slot in front, or else swings the stick. The demo
   * walk hears no paw, so it never has one.
   */
  pawTarget(): TapTarget | undefined;
  /**
   * Runs one tick, in which the critter does what the player asks for and picks
   * up every shown item that it then stands on, in the order of the map, and then
   * what lifted pots left there. Returns the id of the villager that it starts to
   * talk to on this tick, by paw or by arriving at the villager that was tapped.
   */
  update(dtSeconds: number, commands: Commands): string | undefined;
  /**
   * How to draw everybody, alpha of the way between the last two ticks: the
   * critter first, then the villagers in the order of the map.
   */
  states(alpha: number): ActorState[];
}

/** Which of the map's items lie there, and who gets the ones picked up. */
export interface ActorItems {
  /** Whether the item lies on the map now. It is asked again on every tick. */
  shown(spawn: ItemSpawn): boolean;
  /** Takes a shown item that the critter picks up. From then on it is not shown. */
  pick(spawn: ItemSpawn): void;
  /** Takes what a lifted pot left behind: "heart" or the id of an item. */
  pickDrop(itemId: string): void;
}

export interface ActorsOptions {
  /**
   * Where the critter's feet start, as in a saved game, instead of on the map's
   * default spawn. Ignored when the critter cannot stand there, because the map
   * has changed since or a door that was open is closed again.
   */
  readonly start?: Vec;
  /**
   * The spawn on which the critter arrives by a warp, instead of start. When a
   * closed door, bramble or water leaves no room there, it arrives next to it,
   * on the side from which it can walk to the map's default spawn, or else on that
   * spawn.
   */
  readonly entrance?: Vec;
  /**
   * Makes the critter walk round and round the place where it arrives, whatever
   * the player asks for.
   */
  readonly demoWalk?: boolean;
  /**
   * Ignores a pointer that is held since before the critter arrived on the map,
   * until it is let go.
   */
  readonly awaitRelease?: boolean;
  /** Without it, the map's items are not there, and pots leave nothing. */
  readonly items?: ActorItems;
  /** What a pot without holds may leave, from pots.json; without it, nothing. */
  readonly potDrops?: readonly Drop[];
  /**
   * Hears the object id of the wall slot that the critter paws, or arrives at
   * after a tap on it. Without it, the wall slots are nothing to paw or tap.
   */
  readonly onWallSlot?: (objectId: number) => void;
}

/** An item of the map, or what a lifted pot left behind. */
interface LyingItem {
  readonly target: TapTarget;
  /** Whether it lies there now. */
  shown(): boolean;
  /** Takes it off the map. Call it only while it is shown. */
  take(): void;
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
 * Puts the critter on the entrance or the start position, or else on the map's
 * default spawn, or in the middle of a map without one, and every villager on its
 * own place.
 * The map's walls stop them all, every pot stands, and rng makes the villagers'
 * choices and rolls what the pots leave.
 */
export function createActors(
  map: GameMap,
  rng: Rng,
  {
    start: wantedStart,
    entrance,
    demoWalk = false,
    awaitRelease,
    items,
    potDrops = [],
    onWallSlot,
  }: ActorsOptions = {},
): Actors {
  const walls = standingWalls(map);
  const mapArea = walkableArea(map);
  const defaultStart =
    map.defaultSpawn() ?? new Vec(map.cols / 2, map.rows / 2);
  const spots = entrance
    ? [entrance, standNear(walls, entrance, defaultStart)]
    : [wantedStart];
  const start =
    spots.find((spot) => spot && canStand(spot, walls, mapArea)) ??
    defaultStart;

  const player = new Player(start);
  player.walls = walls;
  const villagers = map.npcs.map(({ id, pos, area }) => {
    const villager = new Npc(id, pos, area, rng);
    villager.walls = walls;
    return villager;
  });

  const villagerTargets = villagers.map((villager): TapTarget => ({
    id: villager.id,
    kind: "villager",
    get pos() {
      return villager.pos;
    },
  }));

  const pots = createPots(map.puzzles, { walls, drops: potDrops, rng });
  /** Every pot of the map, lifted or not, with what a tap on it picks. */
  const mapPots = pots.standing().map((pot) => {
    const target: TapTarget = {
      id: String(pot.objectId),
      kind: "pot",
      pos: potCentre(pot),
    };
    return { pot, target };
  });
  function standingPots() {
    const standing = pots.standing();
    return mapPots.filter(({ pot }) => standing.includes(pot));
  }

  /** Every item of the map, shown or not, and then whatever pots have left. */
  const lyingItems = map.items.map((spawn): LyingItem => ({
    target: { id: spawn.itemId, kind: "item", pos: spawn.pos },
    shown: () => items?.shown(spawn) ?? false,
    take: () => items?.pick(spawn),
  }));
  const shownItems = () => lyingItems.filter((item) => item.shown());

  /** What lies where a pot stood, by the pot's object id. */
  const leftByPot = new Map<number, string>();
  /** Lifts the pot, unless it was lifted before, and lays what it left there. */
  function lift({ pot, target }: { pot: PuzzlePiece; target: TapTarget }) {
    const left = pots.lift(pot.objectId);
    if (!left || !items) {
      return;
    }
    leftByPot.set(pot.objectId, left);
    lyingItems.push({
      target: { id: left, kind: "item", pos: target.pos },
      shown: () => leftByPot.has(pot.objectId),
      take() {
        leftByPot.delete(pot.objectId);
        items.pickDrop(left);
      },
    });
  }

  /** Picks up the item, unless it is no longer shown. */
  function pickUp(item: LyingItem) {
    if (item.shown()) {
      item.take();
    }
  }

  function pickUpUnderfoot() {
    for (const item of lyingItems) {
      if (item.target.pos.sub(player.pos).len() <= PICKUP_REACH) {
        pickUp(item);
      }
    }
  }

  const wallSlots = (onWallSlot ? map.wallSlots : []).map(
    ({ objectId, rect }) => {
      const target: TapTarget = {
        id: String(objectId),
        kind: "wall_slot",
        // The nearest point of the slot, as in v1: its middle is out of reach for
        // a critter that stands a little to the side.
        get pos() {
          return rect.clamp(player.pos);
        },
        area: rect,
      };
      return { objectId, target };
    },
  );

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

  /** The one of the candidates that is right in front of the critter, if any. */
  function inFront<T extends { readonly target: TapTarget }>(
    candidates: readonly T[],
  ): T | undefined {
    const picked = pickInteractable(
      player.pos,
      player.facing,
      candidates.map(({ target }) => target.pos),
    );
    return picked === undefined ? undefined : candidates[picked];
  }

  function pawTarget(): TapTarget | undefined {
    return demoWalk
      ? undefined
      : inFront(villagerTargets.map((target) => ({ target })))?.target;
  }

  const pointerWalk = new PointerWalk({ awaitRelease });
  /**
   * Lets the critter walk, talk, pick up an item, lift a pot, use a wall slot or
   * swing as the player asks for, and returns the villager that it starts to talk to.
   */
  function obey(commands: Commands): TapTarget | undefined {
    const reached = pointerWalk.steer(player, commands, walls, mapArea);
    if (reached) {
      return arriveAt(reached);
    }
    if (!commands.paw) {
      return undefined;
    }
    const villager = pawTarget();
    if (villager) {
      // It would walk on during the conversation, away from the villager.
      player.walkAlong([]);
      return villager;
    }
    const item = inFront(shownItems());
    if (item) {
      pickUp(item);
      return undefined;
    }
    const pot = inFront(standingPots());
    if (pot) {
      lift(pot);
      return undefined;
    }
    const slot = inFront(wallSlots);
    if (slot) {
      // It would walk on behind what the slot opens.
      player.walkAlong([]);
      onWallSlot?.(slot.objectId);
    } else {
      // Along the way the critter faces.
      player.swing(NOWHERE);
    }
    return undefined;
  }

  /**
   * Picks up the tapped item, lifts the tapped pot or reports the tapped wall slot
   * that the critter has walked to, or returns the villager. A pot may be gone by
   * now: paw on the way there can have lifted it.
   */
  function arriveAt(reached: TapTarget): TapTarget | undefined {
    if (reached.kind === "villager") {
      return reached;
    }
    const isReached = ({ target }: { target: TapTarget }) => target === reached;
    const item = lyingItems.find(isReached);
    if (item) {
      pickUp(item);
    }
    const pot = mapPots.find(isReached);
    if (pot) {
      lift(pot);
    }
    const slot = wallSlots.find(isReached);
    if (slot) {
      onWallSlot?.(slot.objectId);
    }
    return undefined;
  }

  return {
    player,
    get tapTargets() {
      return [
        ...villagerTargets,
        ...[...standingPots(), ...shownItems(), ...wallSlots].map(
          ({ target }) => target,
        ),
      ];
    },
    potStands: (objectId) =>
      pots.standing().some((pot) => pot.objectId === objectId),
    leftByPot: (objectId) => leftByPot.get(objectId),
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
      pickUpUnderfoot();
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
