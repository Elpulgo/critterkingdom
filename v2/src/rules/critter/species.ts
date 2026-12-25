import { Fields, listOf } from "../content/fields";
import type { Translated } from "../content/fields";

/** The part of the day something happens in. */
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

const TIMES_OF_DAY = ["day", "night"] as const;

/** How often a species is drawn when a critter spawns. */
export type Rarity = (typeof RARITIES)[number];

const RARITIES = ["common", "uncommon", "rare"] as const;

/** One kind of critter, as described in critters.json. */
export interface Species {
  readonly id: string;
  readonly name: Translated;
  /** The kind of place it lives in, such as "pond". */
  readonly habitat: string;
  /** The times of day it is about; empty means any time. */
  readonly activeAt: readonly TimeOfDay[];
  /** The item id of the snack that befriends it. */
  readonly likes: string;
  readonly rarity: Rarity;
  /** The folder of its art under sprites/, such as "critters/firefly". */
  readonly sprite: string;
  /**
   * What it does as a companion: "light" lights the dark, "point" points at
   * hidden things and "fetch" fetches things from shallow water. Empty for
   * none. As in v1, the parser accepts any text.
   */
  readonly ability: string;
  readonly fact: Translated;
  /** The quest flag that must be set for it to appear; empty for none. */
  readonly needsFlag: string;
  /**
   * The species id of the companion the player must have with them for it to
   * appear; empty for none.
   */
  readonly needsCompanion: string;
  /** Whether it only appears on the days it is the daily visitor. */
  readonly dailyVisitor: boolean;
}

/**
 * Whether a companion of this species lights the dark: it opens the light gates
 * and gives light on a dark map.
 */
export function lightsTheDark({ ability }: Pick<Species, "ability">): boolean {
  return ability === "light";
}

/**
 * Reads the species from parsed critters.json: a list of species. Throws,
 * naming the critter, on a missing id, habitat or snack, a duplicate id, an
 * unknown rarity or time of day or a field of the wrong JSON type.
 */
export function parseSpecies(json: unknown): Species[] {
  const seen = new Set<string>();
  return listOf(json, "critters").map((element, index) => {
    const id = new Fields(element, `critter ${index}`).text("id");
    if (!id) {
      throw new Error(`critter ${index}: missing id`);
    }
    const owner = `critter "${id}"`;
    if (seen.has(id)) {
      throw new Error(`${owner}: duplicate id`);
    }
    seen.add(id);
    return parseOne(id, new Fields(element, owner), owner);
  });
}

export function isTimeOfDay(text: string): text is TimeOfDay {
  return (TIMES_OF_DAY as readonly string[]).includes(text);
}

function parseOne(id: string, fields: Fields, owner: string): Species {
  const activeAt = fields.texts("activeAt");
  const rarity = fields.text("rarity");
  const values = {
    id,
    name: fields.translated("name"),
    habitat: fields.text("habitat"),
    likes: fields.text("likes"),
    sprite: fields.text("sprite"),
    ability: fields.text("ability"),
    fact: fields.translated("fact"),
    needsFlag: fields.text("needsFlag"),
    needsCompanion: fields.text("needsCompanion"),
    dailyVisitor: fields.flag("dailyVisitor"),
  };

  if (!values.habitat) {
    throw new Error(`${owner}: missing habitat`);
  }
  if (!values.likes) {
    throw new Error(`${owner}: missing likes`);
  }
  if (!isRarity(rarity)) {
    throw new Error(`${owner}: unknown rarity "${rarity}"`);
  }
  if (!activeAt.every(isTimeOfDay)) {
    const unknown = activeAt.find((time) => !isTimeOfDay(time));
    throw new Error(`${owner}: unknown activeAt "${unknown}"`);
  }
  return { ...values, rarity, activeAt };
}

function isRarity(text: string): text is Rarity {
  return (RARITIES as readonly string[]).includes(text);
}
