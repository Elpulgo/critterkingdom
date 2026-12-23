import { Fields, listOf } from "../content/fields";
import type { Translated } from "../content/fields";

/** One entry of the item catalog. */
export interface Item {
  readonly id: string;
  /** The display name in each language. */
  readonly name: Translated;
  /** The image the UI draws for the item, such as "berry". */
  readonly icon: string;
  /** Whether it is a key item, such as a quest item. */
  readonly key: boolean;
  /** Whether a critter may be offered it in Snack Time. */
  readonly snack: boolean;
}

/**
 * What holding an item lets the critter do. The behaviour behind each ability
 * is code; which item has it is data.
 *
 * - light: opens a light gate, as a companion that lights the dark does
 * - cut_bramble: cuts a bramble in front of the critter
 * - wade: lets the critter wade through shallow water
 * - extra_petal: raises the petal maximum by one for each held
 */
export type Ability = (typeof ABILITIES)[number];

const ABILITIES = ["light", "cut_bramble", "wade", "extra_petal"] as const;

/** One element of items.json: the item and what the catalog tells about it. */
interface Entry {
  readonly item: Item;
  readonly ability: Ability | undefined;
  /** Empty for an item without a pickup image. */
  readonly pickup: string;
  readonly hat: boolean;
}

/** Every item the game knows, in data file order. */
export class Catalog {
  private readonly entries: ReadonlyMap<string, Entry>;

  /** entries holds each item's entry by item id; parseCatalog builds it. */
  constructor(entries: ReadonlyMap<string, Entry>) {
    this.entries = entries;
  }

  items(): Item[] {
    return [...this.entries.values()].map((entry) => entry.item);
  }

  /** The item with this id; undefined when the catalog has none. */
  item(id: string): Item | undefined {
    return this.entries.get(id)?.item;
  }

  /** The item's ability; undefined without one or for an unknown item. */
  ability(id: string): Ability | undefined {
    return this.entries.get(id)?.ability;
  }

  /** Every item with the ability, in catalog order. */
  withAbility(ability: Ability): Item[] {
    return this.items().filter((item) => this.ability(item.id) === ability);
  }

  /**
   * The pickup image of every item that has one, by item id: an image under
   * sprites/ui/ without ".png", such as "icons/berry_64", which the item is
   * drawn with while it lies in the world.
   */
  pickups(): Map<string, string> {
    const pickups = new Map<string, string>();
    for (const [id, { pickup }] of this.entries) {
      if (pickup) {
        pickups.set(id, pickup);
      }
    }
    return pickups;
  }

  /**
   * Whether the item is a hat the critter can wear on its head. Wearing it is
   * cosmetic: it changes no ability.
   */
  isHat(id: string): boolean {
    return this.entries.get(id)?.hat ?? false;
  }

  hats(): Item[] {
    return this.items().filter((item) => this.isHat(item.id));
  }
}

/**
 * Reads the item catalog from parsed items.json: a list of items. Throws on an
 * item with an empty or duplicate id, a missing English or Swedish name, a
 * missing icon, an unknown ability or a field of the wrong JSON type.
 */
export function parseCatalog(json: unknown): Catalog {
  const entries = new Map<string, Entry>();
  listOf(json, "item catalog").forEach((element, index) => {
    const entry = parseEntry(element, index);
    const { id } = entry.item;
    if (entries.has(id)) {
      throw new Error(`${label(index, id)}: duplicate id`);
    }
    entries.set(id, entry);
  });
  return new Catalog(entries);
}

function parseEntry(json: unknown, index: number): Entry {
  const id = new Fields(json, `item ${index}`).text("id");
  const owner = label(index, id);
  const fields = new Fields(json, owner);
  const item: Item = {
    id,
    name: fields.translated("name"),
    icon: fields.text("icon"),
    key: fields.flag("key"),
    snack: fields.flag("snack"),
  };
  const ability = fields.text("ability");
  const pickup = fields.text("pickup");
  const hat = fields.flag("hat");

  const problem = problemWith(item);
  if (problem) {
    throw new Error(`${owner}: ${problem}`);
  }
  if (ability !== "" && !isAbility(ability)) {
    throw new Error(`${owner}: unknown ability "${ability}"`);
  }
  return { item, ability: ability === "" ? undefined : ability, pickup, hat };
}

/** How an error message names an item. */
function label(index: number, id: string): string {
  return `item ${index} "${id}"`;
}

/** What is missing from the item; undefined when nothing is. */
function problemWith(item: Item): string | undefined {
  if (!item.id) {
    return "empty id";
  }
  if (!item.name.en) {
    return "missing en name";
  }
  if (!item.name.sv) {
    return "missing sv name";
  }
  return item.icon ? undefined : "missing icon";
}

function isAbility(text: string): text is Ability {
  return (ABILITIES as readonly string[]).includes(text);
}
