import type { Catalog, Item } from "../inventory/catalog";
import type { Species } from "./species";

/** How many wrong snacks make a critter hop off. */
export const MAX_TRIES = 3;

/** How many snacks a round of Snack Time offers to choose from. */
const CHOICES = 3;

/**
 * How a critter reacts to an offered snack.
 *
 * - giggled: the snack was wrong and the player may try again
 * - befriended: the snack was the one the critter likes
 * - hopped_off: the last try was wrong too; the critter leaves and comes back
 *   later
 */
export type Outcome = "giggled" | "befriended" | "hopped_off";

/**
 * One round of offering snacks to a critter. A round ends when the critter is
 * befriended or hops off; after that every offer returns the same outcome and
 * changes nothing.
 */
export class SnackTime {
  private readonly likes: string;
  private tries = MAX_TRIES;
  private ended: Outcome | undefined;

  constructor(species: Species) {
    this.likes = species.likes;
  }

  /** How many wrong snacks may still be offered before the critter hops off. */
  get triesLeft(): number {
    return this.tries;
  }

  /** Offers the critter the snack with the item id; returns how it reacts. */
  offer(snack: string): Outcome {
    if (this.ended) {
      return this.ended;
    }
    if (snack === this.likes) {
      this.ended = "befriended";
      return this.ended;
    }
    this.tries--;
    if (this.tries > 0) {
      return "giggled";
    }
    this.ended = "hopped_off";
    return this.ended;
  }
}

/**
 * The three snacks to offer a critter of the species: the one it likes and the
 * first two other snacks of the catalog, in catalog order, so each snack keeps
 * its place on the screen. Never a key item, even one marked as a snack.
 * Throws when the critter likes no snack of the catalog or the catalog has
 * fewer than three.
 */
export function snackChoices(species: Species, catalog: Catalog): Item[] {
  const { id, likes } = species;
  const snacks = catalog.items().filter((item) => item.snack && !item.key);
  if (!snacks.some((snack) => snack.id === likes)) {
    throw new Error(
      `critter "${id}": likes "${likes}", which is not a snack in the item catalog`,
    );
  }
  if (snacks.length < CHOICES) {
    throw new Error(
      `the item catalog has ${snacks.length} snacks, Snack Time offers ${CHOICES}`,
    );
  }
  const others = snacks
    .filter((snack) => snack.id !== likes)
    .slice(0, CHOICES - 1);
  return snacks.filter((snack) => snack.id === likes || others.includes(snack));
}
