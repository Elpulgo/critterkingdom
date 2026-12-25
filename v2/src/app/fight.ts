import { overlap } from "../rules/combat/boxes";
import { rollDrops } from "../rules/combat/drops";
import { Effects } from "../rules/combat/effects";
import { type EnemyDef, forPreset, type Preset } from "../rules/combat/enemies";
import { GRUB_DAMAGE } from "../rules/combat/grub";
import { type Health, reached } from "../rules/combat/health";
import {
  CHEER_RADIUS,
  cheerHop,
  NIP_DAMAGE,
  Nipper,
} from "../rules/combat/nip";
import type { Regrowth } from "../rules/combat/regrowth";
import { SparkleShot } from "../rules/combat/sparkle";
import { shootsSparkle, weaponDamage } from "../rules/combat/weapons";
import { type Boss, spawnBoss } from "../rules/entity/boss";
import { Enemy } from "../rules/entity/enemy";
import { INTERACT_REACH } from "../rules/entity/interact";
import type { Player } from "../rules/entity/player";
import { Rect, Vec } from "../rules/geom/geom";
import type { Rng } from "../rules/random";
import type { GameClock } from "../rules/tick";
import type { Grid } from "../rules/world/collision";
import { centreOf } from "../rules/world/markerObject";
import type { BossMarker } from "../rules/world/markers";
import { createRoomLocks } from "../rules/world/rooms";
import type { GameMap } from "../rules/world/tilemap";
import { walkableArea } from "../rules/world/walls";
import type { CompanionSpot } from "./companion";

/** How long everybody holds still when a hit lands on an enemy, in seconds. */
const HOLD_SECONDS = 0.05;

/** Absorbs the rounding of summed ticks, so that a hold ends on its tick. */
const HOLD_SLACK = 1e-9;

/**
 * How near the feet of an undefeated enemy that is awake are to the critter's in a
 * fight, in world units.
 */
const FIGHT_RANGE = 6;

/** How long a fight goes on after the critter lost a petal, in seconds. */
const FIGHT_COOLDOWN_SECONDS = 5;

/** How long the critter naps before it wakes, in seconds. */
const NAP_SECONDS = 1.5;

/** How many petals each touch of a boss or of what it throws takes, as in v1. */
const BOSS_DAMAGE = GRUB_DAMAGE;

/**
 * Where the hearts and the sparkles of the companion start, from its feet: just
 * over its head. On the floor plan, up is towards a smaller y.
 */
const OVER_COMPANION = new Vec(0, -1);

/** Something that a defeated enemy left on the ground. */
export interface GroundDrop {
  /** "heart" or the id of an item. */
  readonly itemId: string;
  /** Where the enemy's feet were when it was defeated, in world units. */
  readonly pos: Vec;
}

export interface FightOptions {
  readonly player: Player;
  /**
   * The walls as they are now, which stop the enemies, bosses and sparkles. The
   * fight blocks the doors of a locked room in them, so give the critter the same.
   */
  readonly walls: Grid;
  /** The critter's petals. It must read the time of clock. */
  readonly health: Health;
  /** Gives the petals of health back while the critter is not in a fight. */
  readonly regrowth: Regrowth;
  /** Where the critter's feet were when it entered the map. */
  readonly entrance: Vec;
  /** Every enemy that the map may have, from enemies.json. */
  readonly definitions: readonly EnemyDef[];
  /** The age preset, which gives the enemies and the bosses their stats. */
  readonly preset: Preset;
  /** Whether Peaceful mode is on when the critter enters the map; off if left out. */
  readonly peaceful?: boolean;
  /** The game time. The fight moves it on, and stops it while it holds. */
  readonly clock: GameClock;
  /** Rolls what the enemies drop. */
  readonly rng: Rng;
  /** The id of the weapon in use, asked at the start of every swing. */
  readonly weapon: () => string;
  /** Hears the id of each enemy once, when it is defeated. */
  readonly onDefeat: (enemyId: string) => void;
  /** Hears the id of each room once, when all its enemies are defeated. */
  readonly onRoomCleared?: (roomId: string) => void;
  /** Hears that the doors of a room shut or opened, which changed the walls. */
  readonly onDoorsMoved?: () => void;
  /**
   * The ids of the bosses that are friends already. The fight adds each boss that
   * it befriends, so pass the same set to every map to keep friends friends.
   * Without it, every boss fights when the critter enters the map.
   */
  readonly friends?: Set<string>;
  /** Hears the id of each boss once, when it is fed and becomes a friend. */
  readonly onBossBefriended?: (bossId: string) => void;
  /**
   * Where the critter's companion is, asked on every tick; undefined when it has
   * none. Without it, nobody helps in the fight. It is not asked before the first
   * tick.
   */
  readonly companion?: () => CompanionSpot | undefined;
  /**
   * The critter wakes from its nap with all its petals and should be placed on
   * wakePoint: the middle of the checkpoint that its feet touched last on this
   * map, or the entrance when they have touched none.
   */
  readonly onWake: (wakePoint: Vec) => void;
}

/** The row of stars of a boss. */
export interface BossStars {
  readonly left: number;
  readonly total: number;
}

/** The enemies and the bosses of one map against the critter. */
export interface Fight {
  /** In the order of the map; a defeated one stays until it has run off. */
  readonly enemies: readonly Enemy[];
  /** The object id of the map's marker that an enemy of the fight stands for. */
  markerOf(enemy: Enemy): number;
  /** In the order of the map; hungry ones and friends stay. */
  readonly bosses: readonly Boss[];
  /** The map's marker that a boss of the fight stands for. */
  bossMarkerOf(boss: Boss): BossMarker;
  /** The stars of the first boss still fighting; undefined when none is. */
  bossStars(): BossStars | undefined;
  /**
   * Makes the nearest hungry boss whose feet are within INTERACT_REACH of the
   * critter's a friend. Does nothing and returns false when there is none.
   */
  feed(): boolean;
  /** Lets hearts rise over the companion; does nothing without one. */
  petCompanion(): void;
  /** How high the companion hops now, in world units; 0 unless it cheers. */
  readonly companionHop: number;
  /** What defeated enemies left and nobody has taken, in the order it fell. */
  readonly drops: readonly GroundDrop[];
  /** Takes the drop off the ground. */
  take(drop: GroundDrop): void;
  readonly effects: Effects;
  /** The sparkles in flight, in the order they were shot. */
  readonly shots: readonly SparkleShot[];
  /**
   * Whether the next update holds everybody still, because a swing or a sparkle
   * has just hit an enemy. Do not update the critter for that tick either.
   */
  readonly holding: boolean;
  /**
   * Makes the critter swing the weapon in use along dir; a zero dir swings the
   * way it faces. A weapon that shoots sends a sparkle that way, and the swing
   * itself then hits nothing. Does nothing and returns false while a swing is
   * under way or the critter naps. A swing that is started on the player itself
   * hits nothing.
   */
  startSwing(dir: Vec): boolean;
  /**
   * Turns Peaceful mode on or off, at once and also while the fight is paused. On,
   * every enemy sleeps and every fighting boss is hungry where it stands, also
   * after a nap, and no more rooms lock; one that is locked already stays so until
   * its enemies are defeated. Off, the enemies wake up, but a hungry boss stays
   * hungry until the critter naps or enters the map again.
   */
  setPeaceful(on: boolean): void;
  /** Whether the doors of the room with this id are shut. */
  roomLocked(roomId: string): boolean;
  /**
   * Whether the critter is in a fight, which keeps its petals from regrowing: a
   * boss fights, however far away, it is in a locked room, an undefeated enemy
   * that is awake is near, or it lost a petal a moment ago.
   */
  fighting(): boolean;
  /**
   * Runs one tick. Call it after the critter's own update: the enemies and the
   * bosses step towards where it stands now, the swing hits, what hurts takes
   * petals, the sparkles fly on, the companion nips, and then the doors of the
   * rooms shut or open.
   *
   * The companion nips the nearest enemy near it for NIP_DAMAGE, as Nipper has it,
   * but no boss and no sleeping enemy, and not while the critter naps. As in v1, a
   * nip holds nobody still, and an enemy that it defeats leaves nothing. The
   * companion cheers when a boss is befriended, a room is cleared, or the last
   * enemy near the critter is defeated that belongs to no room. In Peaceful mode it
   * does neither.
   *
   * When the last petal is gone, the critter naps: nothing can hurt it, and the
   * sparkles and its swing are over. When it wakes, every room that is not cleared
   * is open, and every enemy and every boss stands at its marker again, except for
   * the enemies of cleared rooms. A boss has all its stars unless it is a friend
   * or, in Peaceful mode, hungry.
   * The effects are gone, and what lies on the ground still does.
   */
  update(dtSeconds: number): void;
}

/** A swing under way. */
interface Swing {
  readonly damage: number;
  /** The enemies it has hit, since it hits each only once. */
  readonly hit: Set<Enemy>;
}

/** A sparkle in flight. */
interface Flight {
  readonly shot: SparkleShot;
  readonly damage: number;
}

/**
 * Puts an enemy at each of the map's enemy markers, with the stats of the
 * preset and without the explorer-only ones on Little Explorer, and a boss at
 * each of its boss markers. Throws, naming the map object and the enemy or boss,
 * for a marker whose enemy has no definition or whose boss does not exist.
 */
export function createFight(
  map: GameMap,
  {
    player,
    walls,
    health,
    regrowth,
    entrance,
    definitions,
    preset,
    peaceful: startsPeaceful = false,
    clock,
    rng,
    weapon,
    onDefeat,
    onRoomCleared,
    onDoorsMoved,
    friends = new Set(),
    onBossBefriended,
    companion,
    onWake,
  }: FightOptions,
): Fight {
  const area = walkableArea(map);
  const mapBounds = new Rect(new Vec(0, 0), new Vec(map.cols, map.rows));
  const effects = new Effects();
  let peaceful = startsPeaceful;
  let drops: GroundDrop[] = [];
  const markers = new WeakMap<Enemy, number>();
  let enemies = spawnEnemies();
  const rooms = createRoomLocks(map.rooms, walls, enemies);
  const bossMarkers = new WeakMap<Boss, BossMarker>();
  let bosses = spawnBosses();
  /** Undefined when no swing can hit. */
  let swing: Swing | undefined;
  /** The seconds left of the hold. */
  let holdFor = 0;
  let flights: Flight[] = [];
  let wakePoint = entrance;
  /** When the nap began; undefined while the critter is awake. */
  let napSince: number | undefined;
  const nipper = new Nipper(clock.now);
  /** The id of the companion on the last tick. */
  let helper: number | undefined;
  /** The last cheer, with the id of the companion that cheered. */
  let cheered: { readonly id: number; readonly at: number } | undefined;
  /** The enemies that were defeated on this tick. */
  let beaten: Enemy[] = [];

  function spawnEnemies(): Enemy[] {
    const spawned: Enemy[] = [];
    for (const { objectId, enemyId, pos, explorerOnly } of map.enemies) {
      const def = definitions.find(({ id }) => id === enemyId);
      if (!def) {
        throw new Error(
          `map object ${objectId}: no definition of enemy "${enemyId}"`,
        );
      }
      if (explorerOnly && preset === "little-explorer") {
        continue;
      }
      const enemy = new Enemy(forPreset(def, preset), pos, clock.now, onDefeat);
      enemy.walls = walls;
      if (peaceful) {
        enemy.sleep();
      }
      markers.set(enemy, objectId);
      spawned.push(enemy);
    }
    return spawned;
  }

  function spawnBosses(): Boss[] {
    return map.bosses.map((marker) => {
      const { objectId, bossId, pos } = marker;
      const state = friends.has(bossId) ? "friend" : "fighting";
      const boss = spawnBoss(bossId, state, pos, clock.now, preset);
      if (!boss) {
        throw new Error(`map object ${objectId}: no boss "${bossId}"`);
      }
      boss.walls = walls;
      if (peaceful) {
        boss.calm();
      }
      bossMarkers.set(boss, marker);
      return boss;
    });
  }

  function bossMarkerOf(boss: Boss): BossMarker {
    const marker = bossMarkers.get(boss);
    if (!marker) {
      throw new Error("the boss is not of this fight");
    }
    return marker;
  }

  const isHolding = () => holdFor > HOLD_SLACK;

  /** Lets the swing hit the enemy, unless it cannot or has done so before. */
  function strike({ damage, hit }: Swing, enemy: Enemy) {
    if (
      !hit.has(enemy) &&
      overlap(enemy.hurtBox(), player.swingBox()) &&
      land(enemy, damage)
    ) {
      hit.add(enemy);
    }
  }

  /**
   * Hits the enemy for damage, with the pop of the hit and the poof of a defeat.
   * Returns false when the enemy cannot be hit now.
   */
  function hurtEnemy(enemy: Enemy, damage: number): boolean {
    if (!enemy.hit(damage)) {
      return false;
    }
    effects.add("pop", centreOf(enemy.hurtBox()));
    if (enemy.defeated()) {
      beaten.push(enemy);
      effects.add("poof", centreOf(enemy.box()));
    }
    return true;
  }

  /**
   * Lands a hit of the critter on the enemy, which holds everybody still and makes
   * a defeated enemy leave its drops. Returns false when the enemy cannot be hit
   * now.
   */
  function land(enemy: Enemy, damage: number): boolean {
    if (!hurtEnemy(enemy, damage)) {
      return false;
    }
    holdFor = HOLD_SECONDS;
    if (enemy.defeated()) {
      for (const itemId of rollDrops(enemy.def.drops, rng)) {
        drops.push({ itemId, pos: enemy.pos });
      }
    }
    return true;
  }

  /**
   * Moves every sparkle on. The first undefeated enemy that one touches stops
   * it, or else the first fighting boss, also when that one cannot be hit now. As
   * in v1, a hit on a boss leaves no pop and holds nobody still.
   */
  function flySparkles(dtSeconds: number) {
    for (const { shot, damage } of flights) {
      let landed = false;
      shot.fly(dtSeconds, walls, mapBounds, (box) => {
        const touched = enemies.find(
          (enemy) => !enemy.defeated() && overlap(enemy.hurtBox(), box),
        );
        if (touched) {
          landed = land(touched, damage);
          return true;
        }
        const boss = bosses.find(
          (other) => isFighting(other) && overlap(other.hurtBox(), box),
        );
        landed = boss?.hit(damage) ?? false;
        return boss !== undefined;
      });
      if (shot.done && !landed) {
        effects.add("pop", centreOf(shot.box()));
      }
    }
    flights = flights.filter(({ shot }) => !shot.done);
  }

  /** Lets the companion, if any, nip the enemy whose turn it is. */
  function nip() {
    const spot = companion?.();
    if (spot?.id !== helper) {
      nipper.reset();
      helper = spot?.id;
    }
    if (!spot) {
      return;
    }
    const awake = enemies.filter(
      (enemy) => !enemy.defeated() && !enemy.asleep(),
    );
    const middles = awake.map((enemy) => centreOf(enemy.hurtBox()));
    const picked = nipper.step(spot.pos, middles);
    if (picked !== undefined) {
      hurtEnemy(awake[picked], NIP_DAMAGE);
    }
  }

  /**
   * Lets the companion, if any, cheer a win. Not in Peaceful mode, where v1's
   * companion does.
   */
  function cheer() {
    const spot = companion?.();
    if (spot && !peaceful) {
      effects.add("sparkle", spot.pos.add(OVER_COMPANION));
      cheered = { id: spot.id, at: clock.now() };
    }
  }

  /**
   * Cheers when an enemy near the critter that belongs to no room was defeated on
   * this tick and no other is left near it. The enemies of a room are cheered when
   * that is cleared.
   */
  function cheerInTheOpen() {
    const near = (enemy: Enemy) =>
      centreOf(enemy.hurtBox()).sub(player.pos).len() <= CHEER_RADIUS;
    if (
      beaten.some((enemy) => !rooms.holds(enemy) && near(enemy)) &&
      !enemies.some((enemy) => !enemy.defeated() && near(enemy))
    ) {
      cheer();
    }
  }

  /** Lets each hazard that touches the critter take damage petals. */
  function hurtCritter(hazards: readonly Rect[], damage: number) {
    const body = player.hurtBox();
    for (const hazard of hazards) {
      if (overlap(hazard, body) && health.hit(damage)) {
        effects.add("pop", centreOf(body));
      }
    }
  }

  /** Makes the checkpoint under the critter's feet, if any, its wake point. */
  function touchCheckpoint() {
    const touched = map.checkpoints.find((rect) => rect.contains(player.pos));
    if (touched) {
      wakePoint = centreOf(touched);
    }
  }

  /** Goes on with the nap, and wakes the critter when it is over. */
  function nap() {
    napSince ??= clock.now();
    swing = undefined;
    flights = [];
    if (!reached(clock.now(), napSince + NAP_SECONDS)) {
      return;
    }
    napSince = undefined;
    enemies = rooms.startOver(spawnEnemies());
    bosses = spawnBosses();
    effects.reset();
    nipper.reset();
    cheered = undefined;
    health.wake();
    onWake(wakePoint);
  }

  /** The hungry boss that the critter reaches, the nearest one first. */
  function hungryInReach(): Boss | undefined {
    let picked: Boss | undefined;
    let nearest = Infinity;
    for (const boss of bosses) {
      const distance = boss.pos.sub(player.pos).len();
      if (boss.hungry() && distance <= INTERACT_REACH && distance < nearest) {
        picked = boss;
        nearest = distance;
      }
    }
    return picked;
  }

  /** Shuts and opens the doors of the rooms, and tells of the cleared ones. */
  function updateRooms() {
    const { cleared, doorsMoved } = rooms.update(player.box(), !peaceful);
    if (doorsMoved) {
      onDoorsMoved?.();
    }
    for (const roomId of cleared) {
      onRoomCleared?.(roomId);
      cheer();
    }
  }

  function fighting(): boolean {
    return (
      bosses.some(isFighting) ||
      rooms.lockedAt(player.pos) ||
      health.hurtWithin(FIGHT_COOLDOWN_SECONDS) ||
      enemies.some(
        (enemy) =>
          !enemy.defeated() &&
          !enemy.asleep() &&
          enemy.pos.sub(player.pos).len() <= FIGHT_RANGE,
      )
    );
  }

  return {
    get enemies() {
      return enemies;
    },
    markerOf(enemy) {
      const objectId = markers.get(enemy);
      if (objectId === undefined) {
        throw new Error(`"${enemy.def.id}" is no enemy of this fight`);
      }
      return objectId;
    },
    get bosses() {
      return bosses;
    },
    bossMarkerOf,
    bossStars() {
      const boss = bosses.find(isFighting);
      return boss && { left: boss.stars(), total: boss.kind.stars };
    },
    feed() {
      const boss = hungryInReach();
      if (!boss?.feed()) {
        return false;
      }
      const { bossId } = bossMarkerOf(boss);
      friends.add(bossId);
      const middle = centreOf(boss.hurtBox());
      effects.add("hearts", middle);
      effects.add("sparkle", middle);
      cheer();
      onBossBefriended?.(bossId);
      return true;
    },
    petCompanion() {
      const spot = companion?.();
      if (spot) {
        effects.add("hearts", spot.pos.add(OVER_COMPANION));
      }
    },
    get companionHop() {
      return cheered && cheered.id === companion?.()?.id
        ? cheerHop(clock.now() - cheered.at)
        : 0;
    },
    get drops() {
      return drops;
    },
    take(drop) {
      drops = drops.filter((lying) => lying !== drop);
    },
    effects,
    get shots() {
      return flights.map(({ shot }) => shot);
    },
    get holding() {
      return isHolding();
    },
    startSwing(dir) {
      if (health.napping() || !player.swing(dir)) {
        return false;
      }
      const weaponId = weapon();
      const damage = weaponDamage(weaponId);
      if (shootsSparkle(weaponId)) {
        const shot = new SparkleShot(player.swingOrigin(), player.swingDir());
        flights.push({ shot, damage });
        swing = undefined;
      } else {
        swing = { damage, hit: new Set() };
      }
      return true;
    },
    setPeaceful(on) {
      peaceful = on;
      if (on) {
        enemies.forEach((enemy) => enemy.sleep());
        bosses.forEach((boss) => boss.calm());
      } else {
        enemies.forEach((enemy) => enemy.wake());
      }
    },
    roomLocked: rooms.locked,
    fighting,
    update(dtSeconds) {
      effects.update(dtSeconds);
      if (isHolding()) {
        holdFor -= dtSeconds;
        return;
      }
      clock.advance(dtSeconds);
      beaten = [];
      for (const enemy of enemies) {
        enemy.update(player.pos, area);
        if (swing) {
          strike(swing, enemy);
        }
        hurtCritter(enemy.hazards(), enemy.def.damage);
      }
      for (const boss of bosses) {
        boss.update(player.pos, area);
        // A landed hit ends the only stage in which a boss can be hit, so a swing
        // takes no second star.
        if (swing && overlap(boss.hurtBox(), player.swingBox())) {
          boss.hit(swing.damage);
        }
        hurtCritter(boss.hazards(), BOSS_DAMAGE);
      }
      enemies = enemies.filter((enemy) => !enemy.gone());
      // Only now, so that a swing still hits on the tick on which it ends.
      if (!player.swinging()) {
        swing = undefined;
      }
      touchCheckpoint();
      if (health.napping()) {
        nap();
      } else {
        flySparkles(dtSeconds);
        nip();
      }
      cheerInTheOpen();
      updateRooms();
      regrowth.update(dtSeconds, fighting());
    },
  };
}

/** Whether the boss still has stars, so it is neither hungry nor a friend. */
export function isFighting(boss: Boss): boolean {
  return !boss.hungry() && !boss.friend();
}
