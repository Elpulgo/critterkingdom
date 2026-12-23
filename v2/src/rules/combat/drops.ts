import { Fields } from "../content/fields";
import type { Rng } from "../random";

/** The drop that is no item: it is used up when the critter picks it up. */
export const HEART = "heart";

/** One thing an enemy or a pot may leave behind. */
export interface Drop {
  /** The id of what drops, such as "heart" or "berry". */
  readonly item: string;
  /** The probability of the drop, in (0, 1]. */
  readonly chance: number;
}

/**
 * Rolls a drop table and returns the item of each entry that drops, in the
 * order of the table. Each entry takes one draw of its own and drops when the
 * draw is below its chance, so one roll can leave several things.
 */
export function rollDrops(drops: readonly Drop[], rng: Rng): string[] {
  return drops.filter(({ chance }) => rng() < chance).map(({ item }) => item);
}

/**
 * Reads the drop table of a pot without holds from parsed pots.json:
 * {"drops": [...]}. Throws on a drop with an empty item, a chance outside
 * (0, 1] or a field of the wrong JSON type. An empty table is allowed: such
 * pots drop nothing.
 */
export function parsePotDrops(json: unknown): Drop[] {
  const drops = readDrops(new Fields(json, "pots"));
  const problem = problemWithDrops(drops);
  if (problem) {
    throw new Error(`pots: ${problem}`);
  }
  return drops;
}

/** Reads the "drops" field of an enemy or of pots.json, without its rules. */
export function readDrops(fields: Fields): Drop[] {
  return fields.objects("drops").map((drop) => ({
    item: drop.text("item"),
    chance: drop.number("chance"),
  }));
}

/** What is wrong with the first bad drop; undefined when all are good. */
export function problemWithDrops(drops: readonly Drop[]): string | undefined {
  for (const [index, { item, chance }] of drops.entries()) {
    if (!item) {
      return `drop ${index}: empty item`;
    }
    if (chance <= 0 || chance > 1) {
      return `drop ${index} "${item}": chance ${chance} is outside (0, 1]`;
    }
  }
  return undefined;
}
