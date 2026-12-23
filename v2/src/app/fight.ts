import { overlap } from "../rules/combat/boxes";
import { rollDrops } from "../rules/combat/drops";
import { Effects } from "../rules/combat/effects";
import { type EnemyDef, forPreset, type Preset } from "../rules/combat/enemies";
import { type Health, reached } from "../rules/combat/health";
import type { Regrowth } from "../rules/combat/regrowth";
import { SparkleShot } from "../rules/combat/sparkle";
import { shootsSparkle, weaponDamage } from "../rules/combat/weapons";
import { Enemy } from "../rules/entity/enemy";
import type { Player } from "../rules/entity/player";
import { Rect, Vec } from "../rules/geom/geom";
import type { Rng } from "../rules/random";
import type { GameClock } from "../rules/tick";
import type { Grid } from "../rules/world/collision";
import { centreOf } from "../rules/world/markerObject";
import type { GameMap } from "../rules/world/tilemap";
import { walkableArea } from "../rules/world/walls";

/** How long everybody holds still when a hit lands on an enemy, in seconds. */
const HOLD_SECONDS = 0.05;

/** Absorbs the rounding of summed ticks, so that a hold ends on its tick. */
const HOLD_SLACK = 1e-9;

/**
 * How near an undefeated enemy's feet are to the critter's in a fight, in world
 * units.
 */
const FIGHT_RANGE = 6;

/** How long a fight goes on after the critter lost a petal, in seconds. */
const FIGHT_COOLDOWN_SECONDS = 5;

/** How long the critter naps before it wakes, in seconds. */
const NAP_SECONDS = 1.5;

/** Something that a defeated enemy left on the ground. */
export interface GroundDrop {
  /** "heart" or the id of an item. */
  readonly itemId: string;
  /** Where the enemy's feet were when it was defeated, in world units. */
  readonly pos: Vec;
}

export interface FightOptions {
  readonly player: Player;
  /** The walls as they are now. They stop the enemies and the sparkles. */
  readonly walls: Grid;
  /** The critter's petals. It must read the time of clock. */
  readonly health: Health;
  /** Gives the petals of health back while the critter is not in a fight. */
  readonly regrowth: Regrowth;
  /** Where the critter's feet were when it entered the map. */
  readonly entrance: Vec;
  /** Every enemy that the map may have, from enemies.json. */
  readonly definitions: readonly EnemyDef[];
  /** The age preset, which gives the enemies their stats. */
  readonly preset: Preset;
  /** The game time. The fight moves it on, and stops it while it holds. */
  readonly clock: GameClock;
  /** Rolls what the enemies drop. */
  readonly rng: Rng;
  /** The id of the weapon in use, asked at the start of every swing. */
  readonly weapon: () => string;
  /** Hears the id of each enemy once, when it is defeated. */
  readonly onDefeat: (enemyId: string) => void;
  /**
   * The critter wakes from its nap with all its petals and should be placed on
   * wakePoint: the middle of the checkpoint that its feet touched last on this
   * map, or the entrance when they have touched none.
   */
  readonly onWake: (wakePoint: Vec) => void;
}

/** The enemies of one map against the critter. */
export interface Fight {
  /** In the order of the map; a defeated one stays until it has run off. */
  readonly enemies: readonly Enemy[];
  /** The object id of the map's marker that an enemy of the fight stands for. */
  markerOf(enemy: Enemy): number;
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
   * Whether the critter is in a fight, which keeps its petals from regrowing: an
   * undefeated enemy is near, or it lost a petal a moment ago.
   */
  fighting(): boolean;
  /**
   * Runs one tick. Call it after the critter's own update: the enemies step
   * towards where it stands now, the swing hits, what hurts takes petals, and
   * then the sparkles fly on.
   *
   * When the last petal is gone, the critter naps: nothing can hurt it, and the
   * sparkles and its swing are over. When it wakes, every enemy stands at its
   * marker again, the effects are gone, and what lies on the ground still does.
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
 * preset and without the explorer-only ones on Little Explorer. Throws, naming
 * the map object and the enemy, for a marker whose enemy has no definition.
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
    clock,
    rng,
    weapon,
    onDefeat,
    onWake,
  }: FightOptions,
): Fight {
  const area = walkableArea(map);
  const mapBounds = new Rect(new Vec(0, 0), new Vec(map.cols, map.rows));
  const effects = new Effects();
  let drops: GroundDrop[] = [];
  const markers = new WeakMap<Enemy, number>();
  let enemies = spawnEnemies();
  /** Undefined when no swing can hit. */
  let swing: Swing | undefined;
  /** The seconds left of the hold. */
  let holdFor = 0;
  let flights: Flight[] = [];
  let wakePoint = entrance;
  /** When the nap began; undefined while the critter is awake. */
  let napSince: number | undefined;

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
      markers.set(enemy, objectId);
      spawned.push(enemy);
    }
    return spawned;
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
   * Hits the enemy for damage, with all that a landed hit and a defeat bring.
   * Returns false when the enemy cannot be hit now.
   */
  function land(enemy: Enemy, damage: number): boolean {
    if (!enemy.hit(damage)) {
      return false;
    }
    holdFor = HOLD_SECONDS;
    effects.add("pop", centreOf(enemy.hurtBox()));
    if (enemy.defeated()) {
      effects.add("poof", centreOf(enemy.box()));
      for (const itemId of rollDrops(enemy.def.drops, rng)) {
        drops.push({ itemId, pos: enemy.pos });
      }
    }
    return true;
  }

  /**
   * Moves every sparkle on. The first undefeated enemy that one touches stops
   * it, also when that enemy cannot be hit now.
   */
  function flySparkles(dtSeconds: number) {
    for (const { shot, damage } of flights) {
      let landed = false;
      shot.fly(dtSeconds, walls, mapBounds, (box) => {
        const touched = enemies.find(
          (enemy) => !enemy.defeated() && overlap(enemy.hurtBox(), box),
        );
        landed = touched !== undefined && land(touched, damage);
        return touched !== undefined;
      });
      if (shot.done && !landed) {
        effects.add("pop", centreOf(shot.box()));
      }
    }
    flights = flights.filter(({ shot }) => !shot.done);
  }

  /** Lets everything about the enemy that hurts take petals. */
  function hurtCritter(enemy: Enemy) {
    const body = player.hurtBox();
    for (const hazard of enemy.hazards()) {
      if (overlap(hazard, body) && health.hit(enemy.def.damage)) {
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
    enemies = spawnEnemies();
    effects.reset();
    health.wake();
    onWake(wakePoint);
  }

  function fighting(): boolean {
    return (
      health.hurtWithin(FIGHT_COOLDOWN_SECONDS) ||
      enemies.some(
        (enemy) =>
          !enemy.defeated() && enemy.pos.sub(player.pos).len() <= FIGHT_RANGE,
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
    fighting,
    update(dtSeconds) {
      effects.update(dtSeconds);
      if (isHolding()) {
        holdFor -= dtSeconds;
        return;
      }
      clock.advance(dtSeconds);
      for (const enemy of enemies) {
        enemy.update(player.pos, area);
        if (swing) {
          strike(swing, enemy);
        }
        hurtCritter(enemy);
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
      }
      regrowth.update(dtSeconds, fighting());
    },
  };
}
