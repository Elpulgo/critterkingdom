import { Fields } from "../content/fields";
import type { Catalog } from "../inventory/catalog";
import type { QuestLogState } from "../quest/state";
import type { ItemKey, PuzzleKey } from "./session";

/** One object of one map, as a save names it. */
interface SavedObject {
  readonly map: string;
  readonly object: number;
}

/**
 * The saveable state of a session: a plain JSON value in the shape v1 saves.
 * Lists of the world are sorted by map name and then by object or puzzle id;
 * the optional ones are left out while they are empty.
 *
 * It is a type and not an interface, so that it can be used as the JSON object
 * of any keys that a save's progress holds.
 */
export type SessionState = {
  readonly quests: QuestLogState;
  readonly inventory: {
    /** How many the player holds of each held item, by item id. */
    readonly items: Readonly<Record<string, number>>;
    /** In the order they were unlocked; null for none. */
    readonly stickers: readonly string[] | null;
    /** Empty for none. */
    readonly companion: string;
    /** In the order they were given; null for none. */
    readonly weapons: readonly string[] | null;
    /** The weapon the player chose; left out for none. v1 has no such field. */
    readonly weapon?: string;
    /** The item id of the worn hat; left out for none. */
    readonly hat?: string;
  };
  /** The map items picked up. */
  readonly picked: readonly SavedObject[];
  /** The puzzles solved. */
  readonly solved?: readonly PuzzleKey[];
  /** The key doors opened. */
  readonly opened?: readonly SavedObject[];
  /** The brambles cut. */
  readonly cut?: readonly SavedObject[];
  /** The stickers on wall slots. */
  readonly decor?: readonly (SavedObject & { readonly sticker: string })[];
};

/** A wall slot and the id of the sticker on it. */
export interface WallSticker {
  readonly slot: ItemKey;
  /** Empty for a slot without one. */
  readonly sticker: string;
}

/** Everything a session remembers besides its quest log. */
export interface SessionContents {
  /** Item ids with how many the player holds. */
  readonly items: Iterable<readonly [string, number]>;
  readonly stickers: Iterable<string>;
  /** Undefined for none. */
  readonly companion: string | undefined;
  readonly weapons: Iterable<string>;
  /** The chosen weapon; undefined for none. */
  readonly weapon: string | undefined;
  /** The item id of the worn hat; undefined for none. */
  readonly hat: string | undefined;
  readonly picked: Iterable<ItemKey>;
  readonly solved: Iterable<PuzzleKey>;
  readonly opened: Iterable<ItemKey>;
  readonly cut: Iterable<ItemKey>;
  readonly decor: Iterable<WallSticker>;
}

/** The state of a session, which shares nothing with contents. */
export function toSessionState(
  quests: QuestLogState,
  contents: SessionContents,
): SessionState {
  const { companion = "", weapon, hat } = contents;
  const solved = [...contents.solved]
    .map(({ map, id }) => ({ map, id }))
    .sort((a, b) => compare(a.map, b.map) || compare(a.id, b.id));
  const opened = savedObjects(contents.opened);
  const cut = savedObjects(contents.cut);
  const decor = [...contents.decor]
    .map(({ slot, sticker }) => ({ ...savedObject(slot), sticker }))
    .sort(byMapAndObject);
  return {
    quests,
    inventory: {
      items: Object.fromEntries(
        [...contents.items].filter(([, count]) => count > 0),
      ),
      stickers: listOrNull(contents.stickers),
      companion,
      weapons: listOrNull(contents.weapons),
      ...(weapon && { weapon }),
      ...(hat && { hat }),
    },
    picked: savedObjects(contents.picked),
    ...(solved.length > 0 && { solved }),
    ...(opened.length > 0 && { opened }),
    ...(cut.length > 0 && { cut }),
    ...(decor.length > 0 && { decor }),
  };
}

/**
 * Reads a SessionState from a save, all but its quests. Anything absent or null
 * reads as empty, and a list may name the same thing twice. Throws for an item
 * that the catalog does not know, a negative item count and a field of the
 * wrong JSON type. Whether the hat can be worn and the weapon chosen is left to
 * the session.
 */
export function readSessionContents(
  state: unknown,
  catalog: Catalog,
): SessionContents {
  const fields = new Fields(state, "session");
  const inventory = fields.object("inventory");
  return {
    items: readItems(inventory.object("items"), catalog),
    stickers: inventory.texts("stickers"),
    companion: inventory.text("companion") || undefined,
    weapons: inventory.texts("weapons"),
    weapon: inventory.text("weapon") || undefined,
    hat: inventory.text("hat") || undefined,
    picked: fields.objects("picked").map(readItemKey),
    solved: fields
      .objects("solved")
      .map((puzzle) => ({ map: puzzle.text("map"), id: puzzle.text("id") })),
    opened: fields.objects("opened").map(readItemKey),
    cut: fields.objects("cut").map(readItemKey),
    decor: fields.objects("decor").map((slot) => ({
      slot: readItemKey(slot),
      sticker: slot.text("sticker"),
    })),
  };
}

function readItems(items: Fields, catalog: Catalog): [string, number][] {
  return items.names().map((id) => {
    if (!catalog.item(id)) {
      throw new Error(`session: held item "${id}": unknown item`);
    }
    const count = items.wholeNumber(id);
    if (count < 0) {
      throw new Error(`session: held item "${id}": negative count ${count}`);
    }
    return [id, count];
  });
}

function readItemKey(fields: Fields): ItemKey {
  return { map: fields.text("map"), objectId: fields.wholeNumber("object") };
}

function savedObject({ map, objectId }: ItemKey): SavedObject {
  return { map, object: objectId };
}

function savedObjects(keys: Iterable<ItemKey>): SavedObject[] {
  return [...keys].map(savedObject).sort(byMapAndObject);
}

function byMapAndObject(a: SavedObject, b: SavedObject): number {
  return compare(a.map, b.map) || a.object - b.object;
}

/** Orders texts by their characters' codes, the same in every language. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** v1 writes null for a list that has nothing in it. */
function listOrNull(ids: Iterable<string>): string[] | null {
  const list = [...ids];
  return list.length > 0 ? list : null;
}
