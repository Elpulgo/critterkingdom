import type { Drop } from "../rules/combat/drops";
import type { Facing } from "../rules/entity/facing";
import { PICKUP_REACH, pickInteractable } from "../rules/entity/interact";
import { Npc } from "../rules/entity/npc";
import { Player } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import type { Commands, TapTarget } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import type { ItemSpawn } from "../rules/world/markers";
import { PointerWalk } from "../rules/world/pointerWalk";
import { createPots, potCentre } from "../rules/world/pots";
import type { PuzzlePiece } from "../rules/world/puzzle";
import { standNear } from "../rules/world/route";
import { onGround, type WorldPoint } from "../rules/world/space";
import type { GameMap } from "../rules/world/tilemap";
import { canStand, standingWalls, walkableArea } from "../rules/world/walls";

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
   * have wandered to, then the wild critters, then the pots that still stand, and
   * after them the items that lie there now. What a lifted pot left is one of those
   * items, a heart too.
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
   * Without one, paw meets the wild critter in front or picks up the item there,
   * whichever is nearer, or else lifts the pot in front, or else sleeps in the bed
   * in reach, or else swings the stick. A villager wins over a nearer item, but not
   * over a wild critter that is nearer than both. The demo walk hears no paw, so it
   * never has one.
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

/** The wild critters on the map, and who hears that the player reached one. */
export interface ActorWild {
  /** Those on the map now, with their feet at pos. It is asked again and again. */
  critters(): readonly { readonly id: number; readonly pos: Vec }[];
  /** Called when the critter starts to befriend one, by paw or after a tap. */
  meet(id: number): void;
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
  /** Without it, neither paw nor a tap reaches a wild critter. */
  readonly wild?: ActorWild;
  /**
   * Called when paw reaches a bed, with nobody and nothing else in front of the
   * critter. Without it, paw swings at a bed.
   */
  readonly onSleep?: () => void;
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

/** The kind of prop that the critter sleeps in. */
const BED = "bed";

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
    wild,
    onSleep,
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

  const wildCritters = () => wild?.critters() ?? [];

  /** What a tap on the wild critter picks. It follows the critter around. */
  function wildTarget({ id, pos }: { id: number; pos: Vec }): TapTarget {
    let lastSeen = pos;
    return {
      id: String(id),
      kind: "critter",
      get pos() {
        const critter = wildCritters().find((other) => other.id === id);
        // One that left the map is walked to where it was.
        lastSeen = critter?.pos ?? lastSeen;
        return lastSeen;
      },
    };
  }

  /** Meets the tapped wild critter, unless it left the map in the meantime. */
  function meetTapped(target: TapTarget) {
    const critter = wildCritters().find(({ id }) => String(id) === target.id);
    if (critter) {
      wild?.meet(critter.id);
    }
  }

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

  /**
   * The one of the candidates that is right in front of the critter, if any; the
   * first on a tie.
   */
  function inFront<T extends { readonly target: { readonly pos: Vec } }>(
    candidates: readonly T[],
  ): T | undefined {
    const picked = pickInteractable(
      player.pos,
      player.facing,
      candidates.map(({ target }) => target.pos),
    );
    return picked === undefined ? undefined : candidates[picked];
  }

  const villagersToTalkTo = villagerTargets.map((target) => ({ target }));

  /** The id of the wild critter that paw would meet: one nearer than all else. */
  function wildInFront(): number | undefined {
    const critters = wildCritters().map((critter) => ({ target: critter }));
    const picked = inFront<{ target: { pos: Vec } }>([
      ...villagersToTalkTo,
      ...shownItems(),
      ...critters,
    ]);
    return critters.find((critter) => critter === picked)?.target.id;
  }

  function pawTarget(): TapTarget | undefined {
    return demoWalk || wildInFront() !== undefined
      ? undefined
      : inFront(villagersToTalkTo)?.target;
  }

  const beds = map.props.filter(({ kind }) => kind === BED);
  /**
   * Whether paw reaches a bed. It aims at the point of the bed nearest to the
   * critter's feet, so that a solid bed of any size is reached from every side.
   */
  function bedInReach(): boolean {
    const points = beds.map(({ rect }) => ({
      target: { pos: rect.clamp(player.pos) },
    }));
    return inFront(points) !== undefined;
  }

  const pointerWalk = new PointerWalk({ awaitRelease });
  /**
   * Lets the critter walk, talk, meet a wild critter, pick up an item, lift a pot,
   * sleep or swing as the player asks for, and returns the villager that it starts
   * to talk to.
   */
  function obey(commands: Commands): TapTarget | undefined {
    const reached = pointerWalk.steer(player, commands, walls, mapArea);
    if (reached) {
      return arriveAt(reached);
    }
    if (!commands.paw) {
      return undefined;
    }
    const wildId = wildInFront();
    if (wildId !== undefined) {
      // It would walk on while the two get to know each other.
      player.walkAlong([]);
      wild?.meet(wildId);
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
    } else if (onSleep && bedInReach()) {
      onSleep();
    } else {
      // Along the way the critter faces.
      player.swing(NOWHERE);
    }
    return undefined;
  }

  /**
   * Meets the tapped wild critter, picks up the tapped item or lifts the tapped
   * pot that the critter has walked to, or returns the villager. It may be gone by
   * now: paw on the way there can have lifted the pot.
   */
  function arriveAt(reached: TapTarget): TapTarget | undefined {
    if (reached.kind === "villager") {
      return reached;
    }
    if (reached.kind === "critter") {
      meetTapped(reached);
      return undefined;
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
    return undefined;
  }

  return {
    player,
    get tapTargets() {
      return [
        ...villagerTargets,
        ...wildCritters().map(wildTarget),
        ...[...standingPots(), ...shownItems()].map(({ target }) => target),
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
          position: onGround(map, drawn),
          facing,
          walking: !step.isZero(),
        };
      });
    },
  };
}
