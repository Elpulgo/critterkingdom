import { overlap } from "../rules/combat/boxes";
import { rollDrops } from "../rules/combat/drops";
import { Effects } from "../rules/combat/effects";
import { type EnemyDef, forPreset, type Preset } from "../rules/combat/enemies";
import type { Health } from "../rules/combat/health";
import { weaponDamage } from "../rules/combat/weapons";
import { Enemy } from "../rules/entity/enemy";
import type { Player } from "../rules/entity/player";
import type { Rect, Vec } from "../rules/geom/geom";
import type { Rng } from "../rules/random";
import type { GameClock } from "../rules/tick";
import type { GameMap } from "../rules/world/tilemap";
import { walkableArea } from "../rules/world/walls";

/** How long everybody holds still when a swing lands, in seconds. */
const HOLD_SECONDS = 0.05;

/** Absorbs the rounding of summed ticks, so that a hold ends on its tick. */
const HOLD_SLACK = 1e-9;

/** Something that a defeated enemy left on the ground. */
export interface GroundDrop {
  /** "heart" or the id of an item. */
  readonly itemId: string;
  /** Where the enemy's feet were when it was defeated, in world units. */
  readonly pos: Vec;
}

export interface FightOptions {
  /** The critter. The walls that stop it also stop the enemies. */
  readonly player: Player;
  /** The critter's petals. It must read the time of clock. */
  readonly health: Health;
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
}

/** The enemies of one map against the critter. */
export interface Fight {
  /** In the order of the map; a defeated one stays until it has run off. */
  readonly enemies: readonly Enemy[];
  /** What defeated enemies left, in the order it fell. */
  readonly drops: readonly GroundDrop[];
  readonly effects: Effects;
  /**
   * Whether the next update holds everybody still, because a swing has just
   * landed. Do not update the critter for that tick either.
   */
  readonly holding: boolean;
  /**
   * Makes the critter swing the weapon in use along dir; a zero dir swings the
   * way it faces. Does nothing and returns false while a swing is under way. A
   * swing that is started on the player itself hits nothing.
   */
  startSwing(dir: Vec): boolean;
  /**
   * Runs one tick. Call it after the critter's own update: the enemies step
   * towards where it stands now, the swing hits, and then what hurts takes
   * petals.
   */
  update(dtSeconds: number): void;
}

/** A swing under way. */
interface Swing {
  readonly damage: number;
  /** The enemies it has hit, since it hits each only once. */
  readonly hit: Set<Enemy>;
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
    health,
    definitions,
    preset,
    clock,
    rng,
    weapon,
    onDefeat,
  }: FightOptions,
): Fight {
  const area = walkableArea(map);
  const effects = new Effects();
  const drops: GroundDrop[] = [];
  let enemies = spawnEnemies();
  /** Undefined when no swing can hit. */
  let swing: Swing | undefined;
  /** The seconds left of the hold. */
  let holdFor = 0;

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
      enemy.walls = player.walls;
      spawned.push(enemy);
    }
    return spawned;
  }

  const isHolding = () => holdFor > HOLD_SLACK;

  /** Lets the swing hit the enemy, unless it cannot or has done so before. */
  function strike({ damage, hit }: Swing, enemy: Enemy) {
    if (
      hit.has(enemy) ||
      !overlap(enemy.hurtBox(), player.swingBox()) ||
      !enemy.hit(damage)
    ) {
      return;
    }
    hit.add(enemy);
    holdFor = HOLD_SECONDS;
    effects.add("pop", middle(enemy.hurtBox()));
    if (enemy.defeated()) {
      effects.add("poof", middle(enemy.box()));
      for (const itemId of rollDrops(enemy.def.drops, rng)) {
        drops.push({ itemId, pos: enemy.pos });
      }
    }
  }

  /** Lets everything about the enemy that hurts take petals. */
  function hurtCritter(enemy: Enemy) {
    const body = player.hurtBox();
    for (const hazard of enemy.hazards()) {
      if (overlap(hazard, body) && health.hit(enemy.def.damage)) {
        effects.add("pop", middle(body));
      }
    }
  }

  return {
    get enemies() {
      return enemies;
    },
    drops,
    effects,
    get holding() {
      return isHolding();
    },
    startSwing(dir) {
      if (!player.swing(dir)) {
        return false;
      }
      swing = { damage: weaponDamage(weapon()), hit: new Set() };
      return true;
    },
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
    },
  };
}

function middle({ min, max }: Rect): Vec {
  return min.add(max).scale(0.5);
}
