import { Fields, listOf } from "../content/fields";
import { problemWithDrops, readDrops } from "./drops";
import type { Drop } from "./drops";

/**
 * The shortest wind-up an enemy attack may have before anything can hurt the
 * critter (docs/PLAN.md §2.7).
 */
const MIN_TELEGRAPH_SECONDS = 0.6;

/**
 * The state machine that drives an enemy. Behaviours are code; everything else
 * about an enemy is data.
 *
 * - hop_toward: hops toward the critter
 * - charge: shakes, then charges in a straight line
 * - puff: stands still and puffs spores in four directions
 * - roll: winds up, then rolls in a straight line and stops dizzy, the only
 *   time it can be hit
 * - fly_wave: winds up, then flies toward the critter in one lazy sideways
 *   sway, hurting with its body the whole way
 */
export type Behaviour = (typeof BEHAVIOURS)[number];

const BEHAVIOURS = [
  "hop_toward",
  "charge",
  "puff",
  "roll",
  "fly_wave",
] as const;

/** The age preset chosen for a game, by the name its start option has. */
export type Preset = "explorer" | "little-explorer";

/** The values an age preset can change. */
interface Stats {
  /** How many points of damage defeat the enemy. */
  readonly hp: number;
  /** How many petals one of its hits takes. */
  readonly damage: number;
  /**
   * In world pixels per second: how fast the enemy moves, or for puff how fast
   * its spores travel.
   */
  readonly speed: number;
}

/**
 * The values the Little Explorer preset replaces. An absent one keeps the base
 * value.
 */
export type EnemyOverrides = Partial<Stats>;

/** One kind of enemy, as described in enemies.json. */
export interface EnemyDef extends Stats {
  readonly id: string;
  /** The display name in each language. */
  readonly name: { readonly en: string; readonly sv: string };
  /** The folder of its art under sprites/, such as "enemies/sulky_slime". */
  readonly sprite: string;
  readonly behaviour: Behaviour;
  /** How long the wind-up before each attack lasts, at least 0.6. */
  readonly telegraphSeconds: number;
  readonly drops: readonly Drop[];
  /** The Little Explorer preset's overrides; undefined for none. */
  readonly littleExplorer: EnemyOverrides | undefined;
}

/**
 * Reads the enemies from parsed enemies.json: a list of enemies. Throws, naming
 * the enemy, on a missing or duplicate id, an unknown behaviour, an hp, damage
 * or speed that is not positive, a telegraph shorter than 0.6 seconds, a drop
 * with an empty item or a chance outside (0, 1], a Little Explorer override
 * that is not positive or a field of the wrong JSON type.
 */
export function parseEnemies(json: unknown): EnemyDef[] {
  const seen = new Set<string>();
  return listOf(json, "enemies").map((element, index) => {
    const id = new Fields(element, `enemy ${index}`).text("id");
    if (!id) {
      throw new Error(`enemy ${index}: missing id`);
    }
    const owner = `enemy "${id}"`;
    if (seen.has(id)) {
      throw new Error(`${owner}: duplicate id`);
    }
    seen.add(id);
    return parseEnemy(id, new Fields(element, owner), owner);
  });
}

/**
 * The enemy as it plays on a preset. On Little Explorer each hp, damage and
 * speed with an override is replaced by it; every other value stays.
 */
export function forPreset(enemy: EnemyDef, preset: Preset): EnemyDef {
  const overrides = enemy.littleExplorer;
  if (preset !== "little-explorer" || !overrides) {
    return enemy;
  }
  return {
    ...enemy,
    hp: overrides.hp ?? enemy.hp,
    damage: overrides.damage ?? enemy.damage,
    speed: overrides.speed ?? enemy.speed,
  };
}

function parseEnemy(id: string, fields: Fields, owner: string): EnemyDef {
  const name = fields.object("name");
  const behaviour = fields.text("behaviour");
  const values = {
    id,
    name: { en: name.text("en"), sv: name.text("sv") },
    sprite: fields.text("sprite"),
    hp: fields.wholeNumber("hp"),
    damage: fields.wholeNumber("damage"),
    speed: fields.number("speed"),
    telegraphSeconds: fields.number("telegraphSeconds"),
    drops: readDrops(fields),
    littleExplorer: fields.has("littleExplorer")
      ? readOverrides(fields.object("littleExplorer"))
      : undefined,
  };

  if (!isBehaviour(behaviour)) {
    throw new Error(`${owner}: unknown behaviour "${behaviour}"`);
  }
  const enemy: EnemyDef = { ...values, behaviour };
  const problem = problemWith(enemy);
  if (problem) {
    throw new Error(`${owner}: ${problem}`);
  }
  return enemy;
}

function readOverrides(fields: Fields): EnemyOverrides {
  return {
    hp: fields.has("hp") ? fields.wholeNumber("hp") : undefined,
    damage: fields.has("damage") ? fields.wholeNumber("damage") : undefined,
    speed: fields.has("speed") ? fields.number("speed") : undefined,
  };
}

/** The first rule the enemy breaks; undefined when it breaks none. */
function problemWith(enemy: EnemyDef): string | undefined {
  const { telegraphSeconds, drops } = enemy;
  const stats = problemWithStats(enemy);
  if (stats) {
    return stats;
  }
  if (telegraphSeconds < MIN_TELEGRAPH_SECONDS) {
    return `telegraphSeconds ${telegraphSeconds} is below the minimum ${MIN_TELEGRAPH_SECONDS}`;
  }
  const drop = problemWithDrops(drops);
  if (drop) {
    return drop;
  }
  const little = problemWithStats(forPreset(enemy, "little-explorer"));
  return little && `littleExplorer ${little}`;
}

function problemWithStats({ hp, damage, speed }: Stats): string | undefined {
  if (hp <= 0) {
    return `hp ${hp} is not positive`;
  }
  if (damage <= 0) {
    return `damage ${damage} is not positive`;
  }
  return speed <= 0 ? `speed ${speed} is not positive` : undefined;
}

function isBehaviour(text: string): text is Behaviour {
  return (BEHAVIOURS as readonly string[]).includes(text);
}
