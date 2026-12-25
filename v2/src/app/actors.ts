import { groundHeights } from "../render/world/terrain";
import type { ActionName } from "../rules/anim/animator";
import { aim, inAimCone } from "../rules/combat/aim";
import type { Phase } from "../rules/combat/behaviour";
import { type Drop, HEART } from "../rules/combat/drops";
import type { Cloud, Particle } from "../rules/combat/effects";
import type { Boss } from "../rules/entity/boss";
import type { Enemy } from "../rules/entity/enemy";
import { dir, type Facing } from "../rules/entity/facing";
import { PICKUP_REACH, pickInteractable } from "../rules/entity/interact";
import { Npc } from "../rules/entity/npc";
import { Player, SWING_TIME } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import type { Commands, TapTarget } from "../rules/input/commands";
import type { Ability } from "../rules/inventory/catalog";
import type { Rng } from "../rules/random";
import { type Board, type BoardStart, createBoard } from "../rules/world/board";
import type { Cell } from "../rules/world/collision";
import { createGates } from "../rules/world/gates";
import { centreOf } from "../rules/world/markerObject";
import type { ItemSpawn } from "../rules/world/markers";
import { pieceInFront } from "../rules/world/pieceInFront";
import { PointerWalk } from "../rules/world/pointerWalk";
import { potCentre } from "../rules/world/pots";
import { PushHold } from "../rules/world/pushHold";
import type { PuzzlePiece } from "../rules/world/puzzle";
import type { Gate } from "../rules/world/rooms";
import { standingCell, standNear } from "../rules/world/route";
import { onGround, type WorldPoint } from "../rules/world/space";
import type { GameMap } from "../rules/world/tilemap";
import { canStand, walkableArea } from "../rules/world/walls";
import type { CompanionSpot } from "./companion";
import {
  type BossStars,
  createFight,
  type Fight,
  type FightOptions,
  type GroundDrop,
  isFighting,
} from "./fight";

/** How one of the actors is drawn in a frame. */
export interface ActorState {
  /** Where its feet are, on top of the ground there. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  /** Whether it moved in the last tick. */
  readonly walking: boolean;
}

/** How one enemy is drawn in a frame. */
export interface EnemyState extends ActorState {
  /** The object id of its marker on the map, which it stands at after a nap. */
  readonly objectId: number;
  readonly enemyId: string;
  readonly phase: Phase;
  /** Whether it is defeated and runs off. */
  readonly defeated: boolean;
  /** Whether it sleeps, as in Peaceful mode. */
  readonly asleep: boolean;
  /** How white it is, from 0 to 1. */
  readonly flash: number;
}

/** How one boss is drawn in a frame. */
export interface DrawnBoss {
  /** The object id of its marker on the map, which it stands at after a nap. */
  readonly objectId: number;
  readonly bossId: string;
  /** Where its feet are, on top of the ground there. */
  readonly position: WorldPoint;
  /** The stage of its phase script; a hungry boss and a friend are "idle". */
  readonly stage: string;
  /** Whether it has no stars left and waits for a berry. */
  readonly hungry: boolean;
  /** Whether it has been fed. */
  readonly friend: boolean;
}

/** Something that a boss has thrown and that is still in the air. */
export interface BossHazard {
  /** The boss that threw it. */
  readonly bossId: string;
  /** The middle of it, on the floor plan. */
  readonly middle: Vec;
}

/** The swing of the critter that is under way. */
export interface SwingState {
  /** Where it starts: the middle of the critter's body, on the floor plan. */
  readonly origin: Vec;
  /** The unit vector that it goes along. */
  readonly dir: Vec;
  /** How far it has got, from 0 at its start to 1 at its end. */
  readonly progress: number;
}

/** What the critter does on top of walking and standing. */
export interface CritterAction {
  readonly name: ActionName;
  /** How long it has done so, in seconds. */
  readonly seconds: number;
}

/** The critter that the child plays, and the villagers, enemies and bosses of one map. */
export interface Actors {
  readonly player: Player;
  /** The map's puzzle pieces as they are now, and the walls that they make. */
  readonly board: Board;
  /** Whether the gate with this object id blocks the way now. */
  gateClosed(objectId: number): boolean;
  /** Whether the doors of the room with this id are shut now. */
  roomLocked(roomId: string): boolean;
  /**
   * Turns Peaceful mode on or off for the fight, as Fight has it; does nothing on a
   * map without one.
   */
  setPeaceful(on: boolean): void;
  /**
   * What a tap can pick: the villagers in the order of the map, wherever they
   * have wandered to, then the wild critters, then the enemies that are not
   * defeated, then the pots that still stand, and after them the items that lie
   * there now. What a lifted pot or a defeated enemy left is one of those items, a
   * heart too. Last come the wall slots, when there is an onWallSlot.
   */
  readonly tapTargets: readonly TapTarget[];
  /**
   * Whether the pot with this object id stands: it has not been lifted, or the
   * critter has napped since.
   */
  potStands(objectId: number): boolean;
  /**
   * Where to draw the bottom of the pot that the critter carries and of the one that
   * it has thrown, alpha of the way between the last two ticks. headHeight is how
   * high above the critter's feet it carries a pot. A thrown one sinks from there to
   * the ground.
   */
  potsInAir(alpha: number, headHeight: number): WorldPoint[];
  /**
   * What the lifted pot with this object id left, "heart" or the id of an item,
   * for as long as it lies on the pot's cell; otherwise undefined.
   */
  leftByPot(objectId: number): string | undefined;
  /**
   * The villager that paw would talk to now, right in front of the critter.
   * Without one, paw meets the wild critter in front or picks up the item there,
   * whichever is nearer, or else feeds the nearest hungry boss in reach, whichever
   * way the critter faces, or else acts on the puzzle piece in front, or else
   * reports the wall slot in front, or else sleeps in the bed in reach, or else
   * pets the companion in front, unless an enemy or a fighting boss is just ahead,
   * or else swings the weapon in use, at that enemy or boss if there is one. A
   * villager wins over a nearer item, but not over a wild critter that is
   * nearer than both. A critter that carries a pot throws it, whatever is in front,
   * and the demo walk and a napping critter hear no paw, so they never have one.
   */
  pawTarget(): TapTarget | undefined;
  /**
   * Runs one tick. First the gates open and close, though none closes on the
   * critter. Then the critter does what the player asks for, pushes a block that
   * it has leaned on for PUSH_HOLD seconds, presses the step tile of a cell that
   * it enters, and picks up every shown item that it then stands on, in the order
   * of the map, and then what lifted pots and defeated enemies left there. Shallow
   * water opens at the end of the tick in which the critter can wade for the first
   * time. Returns the id of the villager that it starts to talk to on this tick, by
   * paw or by arriving at the villager that was tapped.
   *
   * Paw throws a pot that the critter carries, the way it faces, and does nothing
   * else then. The pot flies over enemies, bosses and villagers and does nothing to
   * them. While the critter carries a pot it pushes no block by leaning on it, and
   * lifts no other pot.
   *
   * Without a pot, paw does one thing only, in the order that pawTarget tells: it
   * feeds a hungry boss in reach only with no villager, wild critter or item in
   * front, and then does not swing.
   *
   * The critter walks up to a tapped enemy and swings straight at it, one swing
   * after the other, until it is defeated. A direction, another tap, a wall on the
   * way, a conversation and a nap end that.
   *
   * While a hit holds the fight, everybody stands still, and what the player asks
   * for is done afterwards. While the critter naps, it does nothing. It wakes on
   * the fight's wake point with every pot standing again, what they left gone and
   * every puzzle that is not solved starting over. What enemies dropped still lies
   * there.
   */
  update(dtSeconds: number, commands: Commands): string | undefined;
  /**
   * How to draw everybody, alpha of the way between the last two ticks: the
   * critter first, then the villagers in the order of the map.
   */
  states(alpha: number): ActorState[];
  /**
   * How to draw every enemy, alpha of the way between the last two ticks, in the
   * order of the map. One that has run off is not among them.
   */
  enemyStates(alpha: number): EnemyState[];
  /**
   * How to draw every boss, alpha of the way between the last two ticks, in the
   * order of the map. Hungry ones and friends are among them.
   */
  bossStates(alpha: number): DrawnBoss[];
  /** The stars of the first boss still fighting; undefined when none is. */
  bossStars(): BossStars | undefined;
  /**
   * What the critter does now: it naps, or else swings, or else is hurt for the
   * second in which nothing can hurt it again. Undefined when it does none of them.
   */
  action(): CritterAction | undefined;
  /** The swing under way; undefined without one, and while the critter naps. */
  readonly swing: SwingState | undefined;
  /** How high the companion hops now, in world units; 0 unless it cheers. */
  readonly companionHop: number;
  /** What enemies dropped and nobody has picked up, in the order it fell. */
  readonly drops: readonly GroundDrop[];
  /** The middle of every sparkle in flight, on the floor plan. */
  readonly shots: readonly Vec[];
  /** The middle of every spore in the air, on the floor plan. */
  readonly spores: readonly Vec[];
  /** What bosses threw that is still in the air, without their own bodies. */
  readonly bossHazards: readonly BossHazard[];
  /** The particles of every effect under way, the oldest effect first. */
  readonly particles: readonly Particle[];
  /** The cloud of every poof under way, the oldest first. */
  readonly clouds: readonly Cloud[];
}

/** Which of the map's items lie there, and who gets the ones picked up. */
export interface ActorItems {
  /**
   * Whether the item lies on the map now. It is asked again on every tick, and
   * for the item that a pot holds, which has the pot's object id, once that is
   * lifted.
   */
  shown(spawn: ItemSpawn): boolean;
  /** Takes a shown item that the critter picks up. From then on it is not shown. */
  pick(spawn: ItemSpawn): void;
  /**
   * Takes what a lifted pot rolled or a defeated enemy left behind: the id of an
   * item, or "heart" for a pot's heart on a map without a fight.
   */
  pickDrop(itemId: string): void;
}

/** The wild critters on the map, and who hears that the player reached one. */
export interface ActorWild {
  /** Those on the map now, with their feet at pos. It is asked again and again. */
  critters(): readonly { readonly id: number; readonly pos: Vec }[];
  /** Called when the critter starts to befriend one, by paw or after a tap. */
  meet(id: number): void;
}

/**
 * What the enemies and the bosses of a map need. The petals, their regrowth and
 * the game time go on from map to map.
 */
export type ActorsFight = Pick<
  FightOptions,
  | "definitions"
  | "preset"
  | "peaceful"
  | "health"
  | "regrowth"
  | "clock"
  | "weapon"
  | "onDefeat"
  | "onRoomCleared"
  | "friends"
  | "onBossBefriended"
> & {
  /**
   * Whether the fight stands still now, asked on every tick. The enemies, the
   * bosses, the sparkles and a nap then wait, nothing can hurt the critter, and it
   * does not swing at a tapped enemy. The critter and the villagers can still walk.
   */
  readonly paused: () => boolean;
};

/**
 * What the game remembers of the map's puzzle pieces, and who hears of what
 * changes on them. Doors and brambles go by their object id in the map file.
 */
export interface ActorPieces {
  /** Whether the puzzle was solved on an earlier visit. */
  puzzleSolved(puzzle: string): boolean;
  /** Takes a puzzle that is solved now, also by the way the map itself is. */
  onSolved(puzzle: string): void;
  /** Whether the key door was opened on an earlier visit. */
  doorOpened(objectId: number): boolean;
  /** Opens the key door for a key, and returns whether it is open now. */
  unlockDoor(objectId: number): boolean;
  /** Whether the bramble was cut on an earlier visit. */
  brambleCut(objectId: number): boolean;
  /** Takes a bramble that the critter cuts. */
  onBrambleCut(objectId: number): void;
  /** Whether the critter holds an item with the ability now. */
  holds(ability: Ability): boolean;
  /** Whether what the gate needs is there now. It is asked again on every tick. */
  gateOpen(gate: Gate): boolean;
}

export interface ActorsOptions {
  /**
   * Where the critter's feet start, as in a saved game, instead of on the map's
   * default spawn. Ignored when the critter cannot stand there, because the map
   * has changed since or a door or gate that was open is closed again.
   */
  readonly start?: Vec;
  /**
   * The spawn on which the critter arrives by a warp, instead of start. When a
   * closed door, gate, bramble or water leaves no room there, it arrives next to
   * it, on the side from which it can walk to the map's default spawn, or else on
   * that spawn.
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
  /**
   * Without it, the map's items are not there, pots leave nothing, and what an
   * enemy dropped is gone once picked up, though a heart still heals.
   */
  readonly items?: ActorItems;
  /** What a pot without holds may leave, from pots.json; without it, nothing. */
  readonly potDrops?: readonly Drop[];
  /**
   * Hears the object id of the wall slot that the critter paws, or arrives at
   * after a tap on it. Without it, the wall slots are nothing to paw or tap.
   */
  readonly onWallSlot?: (objectId: number) => void;
  /** Without it, the map has no enemies or bosses, and a swing hits nothing. */
  readonly fight?: ActorsFight;
  /**
   * Called when the critter wakes from its nap, on the spot where it wakes, with
   * the pots and the puzzles back as they were.
   */
  readonly onWake?: () => void;
  /** Without it, neither paw nor a tap reaches a wild critter. */
  readonly wild?: ActorWild;
  /**
   * Where the critter's companion is, which helps in the fight and which paw pets.
   * It is asked on every tick, but not before the first. Without it, or without a
   * fight, neither happens.
   */
  readonly companion?: () => CompanionSpot | undefined;
  /**
   * Called when paw reaches a bed, with nobody and nothing else in front of the
   * critter and no hungry boss in reach. Without it, paw swings at a bed.
   */
  readonly onSleep?: () => void;
  /**
   * Without it, every puzzle piece starts as the map has it, nobody hears of a
   * solved puzzle, every gate is closed, and the critter never wades, opens a key
   * door or cuts a bramble.
   */
  readonly pieces?: ActorPieces;
}

/** An item of the map, or what a lifted pot or a defeated enemy left behind. */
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

/** How many petals a heart gives back. */
const HEART_PETALS = 1;

/**
 * Puts the critter on the entrance or the start position, or else on the map's
 * default spawn, or in the middle of a map without one, and every villager on its
 * own place. With fight, an enemy or a boss stands at each of the map's markers for
 * one. The map's walls, puzzle pieces and closed gates stop them all, every pot
 * stands, and rng makes the villagers' choices and rolls what the pots and the
 * enemies leave. Throws, as createFight does, for a marker of an unknown enemy or boss.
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
    fight: fightNeeds,
    onWake,
    wild,
    companion,
    onSleep,
    pieces,
  }: ActorsOptions = {},
): Actors {
  const board = createBoard(map, pieces && remembered(map, pieces), {
    drops: potDrops,
    rng,
  });
  const { walls } = board;
  const gates = createGates(map.gates, walls);
  // Before the critter is there, so that it is never placed in a closed one.
  gates.update(pieces?.gateOpen);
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

  /** Every pot of the map, lifted or not, with what a tap on it picks. */
  const pots = map.puzzles.filter(({ kind }) => kind === "pot");
  const mapPots = pots.map((pot) => {
    const target: TapTarget = {
      id: String(pot.objectId),
      kind: "pot",
      pos: potCentre(pot),
    };
    return { pot, target };
  });
  const standingPots = () =>
    mapPots.filter(({ pot }) => board.potStanding(pot.objectId));

  const mapItems = map.items.map((spawn): LyingItem => ({
    target: { id: spawn.itemId, kind: "item", pos: spawn.pos },
    shown: () => items?.shown(spawn) ?? false,
    take: () => items?.pick(spawn),
  }));

  /** What lies where a pot stood, by the pot's object id. */
  const leftByPot = new Map<number, LyingItem>();
  /**
   * Lifts the pot, unless it was lifted before or the critter carries another one,
   * and lays what it left there. The item that a pot holds is an item of the map,
   * which is given only once; a heart and what the pot rolled come back with the pot.
   */
  function lift({ objectId, holds, min }: PuzzlePiece) {
    const left = board.lift(objectId);
    if (left === undefined) {
      return;
    }
    replanWalk();
    if (!left || !items) {
      return;
    }
    const pos = potCentre({ min });
    const spawn: ItemSpawn = { objectId, itemId: left, quest: "", pos };
    const once = holds !== "" && holds !== HEART;
    if (once && !items.shown(spawn)) {
      return;
    }
    const item: LyingItem = {
      target: { id: left, kind: "item", pos },
      shown: () => leftByPot.get(objectId) === item,
      take() {
        leftByPot.delete(objectId);
        if (once) {
          items.pick(spawn);
        } else {
          receive(left);
        }
      },
    };
    leftByPot.set(objectId, item);
  }

  /** The item that each drop is, so that a tapped one stays the same target. */
  const dropItems = new WeakMap<GroundDrop, LyingItem>();
  function dropItem(from: Fight, drop: GroundDrop): LyingItem {
    const item = dropItems.get(drop) ?? {
      target: { id: drop.itemId, kind: "item", pos: drop.pos },
      shown: () => from.drops.includes(drop),
      take() {
        from.take(drop);
        receive(drop.itemId);
      },
    };
    dropItems.set(drop, item);
    return item;
  }

  /** What a tap on each enemy picks, so that it stays the same target. */
  const enemyTargets = new WeakMap<Enemy, TapTarget>();
  function enemyTarget(enemy: Enemy): TapTarget {
    const target = enemyTargets.get(enemy) ?? {
      id: enemy.def.id,
      kind: "enemy",
      get pos() {
        return enemy.pos;
      },
      get defeated() {
        return enemy.defeated();
      },
    };
    enemyTargets.set(enemy, target);
    return target;
  }
  const undefeated = () =>
    fight?.enemies.filter((enemy) => !enemy.defeated()) ?? [];

  /** Every item of the map, shown or not, and then what pots and enemies left. */
  function lyingItems(): LyingItem[] {
    return [
      ...mapItems,
      ...leftByPot.values(),
      ...(fight?.drops.map((drop) => dropItem(fight, drop)) ?? []),
    ];
  }
  const shownItems = () => lyingItems().filter((item) => item.shown());

  /** Lets a heart heal, and gives anything else that was left to the player. */
  function receive(itemId: string) {
    if (itemId === HEART && fightNeeds) {
      fightNeeds.health.heal(HEART_PETALS);
    } else {
      items?.pickDrop(itemId);
    }
  }

  /** Picks up the item, unless it is no longer shown. */
  function pickUp(item: LyingItem) {
    if (!item.shown()) {
      return;
    }
    item.take();
    const { id, pos } = item.target;
    fight?.effects.add(id === HEART ? "hearts" : "sparkle", pos);
  }

  function pickUpUnderfoot() {
    for (const item of lyingItems()) {
      if (item.target.pos.sub(player.pos).len() <= PICKUP_REACH) {
        pickUp(item);
      }
    }
  }

  const drawnHeight = groundHeights(map);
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
        // Where wallStickers.ts draws the sticker or the mark: on top of the wall.
        areaHeight: drawnHeight(rect.min),
      };
      return { objectId, target };
    },
  );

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

  let pointerWalk = new PointerWalk({ awaitRelease });
  const pushHold = new PushHold();

  /** Leads the critter's walk along the walls as they are now. */
  function replanWalk() {
    pointerWalk.replan(player, walls);
  }

  /** Opens and closes the gates by what the critter has and has done now. */
  function updateGates() {
    if (gates.update(pieces?.gateOpen, player.box())) {
      replanWalk();
    }
  }

  /** Tells of the puzzles that are solved now, whose doors have opened. */
  function reportSolved() {
    for (const puzzle of board.takeSolved()) {
      replanWalk();
      pieces?.onSolved(puzzle);
    }
  }
  // What the map itself has solved.
  reportSolved();

  /** Presses the step tile under the critter, unless it was on that cell before. */
  function stepFrom(before: Cell) {
    const cell = standingCell(walls, player.pos);
    if (cell.col !== before.col || cell.row !== before.row) {
      board.step(cell);
    }
  }

  /**
   * Pushes the block that the player has the critter lean on for long enough, unless
   * it has its paws full with a pot.
   */
  function pushByWalking(dtSeconds: number, commands: Commands) {
    const steering =
      board.carriedPot() === undefined
        ? pointerWalk.steering(player, commands, walls, mapArea)
        : undefined;
    if (pushHold.update(dtSeconds, player, steering, board)) {
      replanWalk();
    }
  }

  const everybody = [player, ...villagers];
  /** Where everybody was a tick ago, in the same order. */
  let previous = everybody.map(({ pos }) => pos);

  const fight =
    fightNeeds &&
    createFight(map, {
      ...fightNeeds,
      player,
      walls,
      entrance: start,
      rng,
      onDoorsMoved: replanWalk,
      companion,
      onWake: wakeUp,
    });
  /** How far the thrown pot had flown a tick ago. */
  let flownBefore = 0;
  /** Where each enemy was a tick ago. */
  let enemiesBefore = new Map<Enemy, Vec>();
  /** Where each boss was a tick ago. */
  let bossesBefore = new Map<Boss, Vec>();
  const napping = () => fightNeeds?.health.napping() ?? false;

  /**
   * Puts the critter on wakePoint after its nap, and the pots and the unsolved
   * puzzles back as they were. A pointer that is still held is ignored until it is
   * let go.
   */
  function wakeUp(wakePoint: Vec) {
    player.place(wakePoint);
    // It is drawn there at once, not on its way there.
    previous[0] = wakePoint;
    pointerWalk = new PointerWalk({ awaitRelease: true });
    board.startOver();
    leftByPot.clear();
    onWake?.();
  }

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
    return demoWalk ||
      napping() ||
      board.carriedPot() !== undefined ||
      wildInFront() !== undefined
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

  /** The middle of everybody that a swing can go for. */
  function swingTargets(): Vec[] {
    const bosses = fight?.bosses.filter(isFighting) ?? [];
    return [...undefeated(), ...bosses].map((target) =>
      centreOf(target.hurtBox()),
    );
  }

  /**
   * Whether paw pets the companion. That stands a step behind on the critter's
   * trail, so it is in front whenever the critter turns back; with an enemy or a
   * fighting boss ahead, paw must still swing then.
   */
  function companionToPet(): boolean {
    const spot = fight && companion?.();
    const origin = player.swingOrigin();
    return (
      spot !== undefined &&
      inFront([{ target: spot }]) !== undefined &&
      !swingTargets().some((middle) =>
        inAimCone(origin, dir(player.facing), middle),
      )
    );
  }

  /**
   * Swings the weapon in use at the undefeated enemy or fighting boss just ahead,
   * or straight ahead.
   */
  function swing() {
    if (!fight) {
      // Along the way the critter faces.
      player.swing(NOWHERE);
      return;
    }
    fight.startSwing(
      aim(player.swingOrigin(), dir(player.facing), swingTargets()),
    );
  }

  /**
   * Swings straight at the enemy that was tapped, unless a swing is under way or
   * the fight is paused.
   */
  function swingAt(target: TapTarget) {
    if (fightNeeds?.paused()) {
      return;
    }
    const enemy = undefeated().find((other) => enemyTarget(other) === target);
    if (enemy) {
      fight?.startSwing(player.aimAt(enemy.hurtBox()));
    }
  }

  /**
   * Pushes the block, lights the mushroom, lifts the pot, opens the key door or
   * cuts the bramble, if the piece can react and the critter has what that takes.
   */
  function pawAt(piece: PuzzlePiece) {
    const { kind, objectId } = piece;
    const cell = board.blockCell(objectId);
    if (cell) {
      if (board.push(cell, player.facing)) {
        replanWalk();
      }
    } else if (kind === "mushroom") {
      board.light(objectId);
    } else if (kind === "pot") {
      lift(piece);
    } else if (kind === "door") {
      if (pieces?.unlockDoor(objectId) && board.unlock(objectId)) {
        replanWalk();
      }
    } else if (pieces?.holds("cut_bramble") && board.cut(objectId)) {
      replanWalk();
      pieces.onBrambleCut(objectId);
    }
  }

  /**
   * Lets the critter walk, throw its pot, talk, meet a wild critter, pick up an
   * item, feed a boss, act on a puzzle piece, use a wall slot, sleep, pet its
   * companion or swing as the player asks for, and returns the villager that it
   * starts to talk to.
   */
  function obey(commands: Commands): TapTarget | undefined {
    const throws = commands.paw && board.throwPot(player.pos, player.facing);
    if (throws) {
      flownBefore = 0;
    }
    const reached = pointerWalk.steer(player, commands, walls, mapArea);
    if (reached?.kind === "enemy") {
      swingAt(reached);
    } else if (reached) {
      return arriveAt(reached);
    }
    if (!commands.paw || throws) {
      return undefined;
    }
    const wildId = wildInFront();
    if (wildId !== undefined) {
      // It would walk on while the two get to know each other.
      pointerWalk.giveUp(player);
      wild?.meet(wildId);
      return undefined;
    }
    const villager = pawTarget();
    if (villager) {
      // It would walk on during the conversation, away from the villager, or go
      // on swinging at an enemy.
      pointerWalk.giveUp(player);
      return villager;
    }
    const item = inFront(shownItems());
    if (item) {
      pickUp(item);
      return undefined;
    }
    if (fight?.feed()) {
      return undefined;
    }
    const piece = pieceInFront(map.puzzles, board, player.pos, player.facing);
    if (piece) {
      pawAt(piece);
      return undefined;
    }
    const slot = inFront(wallSlots);
    if (slot) {
      // It would walk on behind what the slot opens.
      pointerWalk.giveUp(player);
      onWallSlot?.(slot.objectId);
    } else if (onSleep && bedInReach()) {
      onSleep();
    } else if (companionToPet()) {
      fight?.petCompanion();
    } else {
      swing();
    }
    return undefined;
  }

  /**
   * Meets the tapped wild critter, picks up the tapped item, lifts the tapped pot
   * or reports the tapped wall slot that the critter has walked to, or returns the
   * villager. It may be gone by now: paw on the way there can have lifted the pot.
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
    const item = lyingItems().find(isReached);
    if (item) {
      pickUp(item);
    }
    const pot = mapPots.find(isReached);
    if (pot) {
      lift(pot.pot);
    }
    const slot = wallSlots.find(isReached);
    if (slot) {
      onWallSlot?.(slot.objectId);
    }
    return undefined;
  }

  /**
   * What the player asked for during the hold of a hit. A paw or a short tap then
   * would otherwise be lost.
   */
  let asked: Commands | undefined;
  /** The commands, with a paw and a tap asked for before that nobody heard yet. */
  function withAsked(commands: Commands): Commands {
    return {
      ...commands,
      paw: commands.paw || (asked?.paw ?? false),
      pointer: commands.pointer ?? asked?.pointer,
    };
  }

  /** How to draw feet at pos that were at before a tick ago. */
  function drawnAt(before: Vec, pos: Vec, alpha: number): WorldPoint {
    const drawn = before.add(pos.sub(before).scale(alpha));
    return onGround(map, drawn);
  }

  return {
    player,
    board,
    gateClosed: gates.closed,
    roomLocked: (roomId) => fight?.roomLocked(roomId) ?? false,
    setPeaceful: (on) => fight?.setPeaceful(on),
    get tapTargets() {
      return [
        ...villagerTargets,
        ...wildCritters().map(wildTarget),
        ...undefeated().map(enemyTarget),
        ...[...standingPots(), ...shownItems(), ...wallSlots].map(
          ({ target }) => target,
        ),
      ];
    },
    potStands: board.potStanding,
    potsInAir(alpha, headHeight) {
      const places: WorldPoint[] = [];
      const put = ({ x, y, z }: WorldPoint, height: number) =>
        places.push({ x, y: y + height, z });
      if (board.carriedPot() !== undefined) {
        put(drawnAt(previous[0], player.pos, alpha), headHeight);
      }
      const thrown = board.thrownPot();
      if (thrown) {
        const flown = flownBefore + (thrown.flown - flownBefore) * alpha;
        const { pos, height } = thrown.at(flown);
        put(onGround(map, pos), height * headHeight);
      }
      return places;
    },
    leftByPot: (objectId) => leftByPot.get(objectId)?.target.id,
    pawTarget,
    update(dtSeconds, commands) {
      previous = everybody.map(({ pos }) => pos);
      enemiesBefore = new Map(
        fight?.enemies.map((enemy) => [enemy, enemy.pos]),
      );
      bossesBefore = new Map(fight?.bosses.map((boss) => [boss, boss.pos]));
      flownBefore = board.thrownPot()?.flown ?? 0;
      if (fight?.holding) {
        asked = withAsked(commands);
        fight.update(dtSeconds);
        return undefined;
      }
      const heard = withAsked(commands);
      asked = undefined;

      updateGates();
      const cell = standingCell(walls, player.pos);
      const naps = napping();
      let move = NOWHERE;
      let talkTo: TapTarget | undefined;
      if (naps) {
        // It would go on with the walk that it was on when it fell asleep.
        player.walkAlong([]);
      } else if (demoWalk) {
        keepWalkingTheLoop();
      } else {
        talkTo = obey(heard);
        move = heard.move;
      }
      player.update(dtSeconds, move, mapArea);
      board.flyPot(dtSeconds);
      if (!demoWalk && !naps) {
        pushByWalking(dtSeconds, heard);
      }
      stepFrom(cell);
      reportSolved();
      villagers.forEach((villager) => villager.update(dtSeconds, player.pos));
      if (!naps) {
        pickUpUnderfoot();
      }
      if (!board.wading() && pieces?.holds("wade")) {
        board.wade();
        replanWalk();
      }
      if (!fightNeeds?.paused()) {
        fight?.update(dtSeconds);
      }
      return talkTo?.id;
    },
    states(alpha) {
      return everybody.map(({ pos, facing }, i) => ({
        position: drawnAt(previous[i], pos, alpha),
        facing,
        walking: !pos.sub(previous[i]).isZero(),
      }));
    },
    enemyStates(alpha) {
      if (!fight) {
        return [];
      }
      return fight.enemies.map((enemy) => {
        // One that has just come back was nowhere a tick ago.
        const before = enemiesBefore.get(enemy) ?? enemy.pos;
        return {
          objectId: fight.markerOf(enemy),
          enemyId: enemy.def.id,
          position: drawnAt(before, enemy.pos, alpha),
          facing: enemy.facing,
          walking: !enemy.pos.sub(before).isZero(),
          phase: enemy.phase(),
          defeated: enemy.defeated(),
          asleep: enemy.asleep(),
          flash: enemy.flash(),
        };
      });
    },
    bossStates(alpha) {
      if (!fight) {
        return [];
      }
      return fight.bosses.map((boss) => {
        const { objectId, bossId } = fight.bossMarkerOf(boss);
        // One that has just come back was nowhere a tick ago.
        const before = bossesBefore.get(boss) ?? boss.pos;
        return {
          objectId,
          bossId,
          position: drawnAt(before, boss.pos, alpha),
          stage: boss.stage(),
          hungry: boss.hungry(),
          friend: boss.friend(),
        };
      });
    },
    bossStars: () => fight?.bossStars(),
    action() {
      const health = fightNeeds?.health;
      const sinceHit = health?.sinceHit() ?? 0;
      if (health?.napping()) {
        return { name: "nap", seconds: sinceHit };
      }
      if (player.swinging()) {
        return { name: "swing", seconds: player.swingProgress() * SWING_TIME };
      }
      return health?.invulnerable()
        ? { name: "hurt", seconds: sinceHit }
        : undefined;
    },
    get swing() {
      return player.swinging() && !napping()
        ? {
            origin: player.swingOrigin(),
            dir: player.swingDir(),
            progress: player.swingProgress(),
          }
        : undefined;
    },
    get companionHop() {
      return fight?.companionHop ?? 0;
    },
    get drops() {
      return fight?.drops ?? [];
    },
    get shots() {
      return (fight?.shots ?? []).map((shot) => centreOf(shot.box()));
    },
    get spores() {
      return (fight?.enemies ?? [])
        .filter(({ def }) => def.behaviour === "puff")
        .flatMap((enemy) => enemy.hazards().map(centreOf));
    },
    get bossHazards() {
      if (!fight) {
        return [];
      }
      return fight.bosses.flatMap((boss) => {
        const { bossId } = fight.bossMarkerOf(boss);
        return boss.thrown().map((box) => ({ bossId, middle: centreOf(box) }));
      });
    },
    get particles() {
      return fight?.effects.particles() ?? [];
    },
    get clouds() {
      return fight?.effects.clouds() ?? [];
    },
  };
}

/** How the map's board starts with what the game remembers of its pieces. */
function remembered(
  { puzzles }: GameMap,
  { puzzleSolved, doorOpened, brambleCut, holds }: ActorPieces,
): BoardStart {
  return {
    solved: [...new Set(puzzles.map(({ puzzle }) => puzzle))].filter(
      (puzzle) => puzzle !== "" && puzzleSolved(puzzle),
    ),
    openDoors: puzzles
      .filter(({ key, objectId }) => key && doorOpened(objectId))
      .map(({ objectId }) => objectId),
    cutBrambles: puzzles
      .filter(
        ({ kind, objectId }) => kind === "bramble" && brambleCut(objectId),
      )
      .map(({ objectId }) => objectId),
    wading: holds("wade"),
  };
}
