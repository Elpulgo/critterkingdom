import type { TimeOfDay } from "../critter/species";
import type { Catalog } from "../inventory/catalog";
import { Inventory } from "../inventory/inventory";
import type { Quest, Reward } from "../quest/definition";
import type { Change, Entry, QuestLog } from "../quest/log";
import { restoreQuestLog, snapshot } from "../quest/state";
import { readSessionContents, toSessionState } from "./sessionState";
import type {
  SessionContents,
  SessionState,
  WallSticker,
} from "./sessionState";
import type { InitialTalkState, TalkState } from "./talkState";

/** One object of one map: an item, a key door, a bramble or a wall slot. */
export interface ItemKey {
  /** The map's name. */
  readonly map: string;
  /** The id of the object in the map file. */
  readonly objectId: number;
}

/** One puzzle of one map. */
export interface PuzzleKey {
  /** The map's name. */
  readonly map: string;
  /** The puzzle id that the pieces of the puzzle share in the map file. */
  readonly id: string;
}

/** The id of the item that opens a key door. */
const KEY_ITEM = "key";

/**
 * One playthrough: the quest log, the items and weapons the player holds, the
 * weapon chosen, the hat worn, the unlocked stickers, the companion, and what changed in the world:
 * the map items picked up, the puzzles solved, the key doors opened, the
 * brambles cut and the stickers on the walls.
 */
export interface Session extends TalkState {
  /**
   * Starts the quest as TalkState says. If its first step counts held items, it
   * starts with those the player holds, and the listeners hear of that move.
   * The start is a save point, before the one of that move.
   */
  startQuest(id: string): void;
  /**
   * Picks up a map item: the player holds one more of it, and an active collect
   * step for it counts it. Throws, and changes nothing, for a map item picked
   * before and for an item that the catalog does not know.
   */
  collect(key: ItemKey, itemId: string): void;
  /**
   * Picks up an item that an enemy or a pot left on the ground. It counts as a
   * map item does, but no map item is remembered as picked. Throws, and changes
   * nothing, for an item that the catalog does not know.
   */
  collectDrop(itemId: string): void;
  /**
   * Hands the player one of an item that comes from no map, such as a boss's
   * reward. An active collect step for it counts it, and then it is a save
   * point. Throws, and changes nothing, for an item that the catalog does not
   * know.
   */
  give(itemId: string): void;
  /**
   * Takes one of the item from the player. Returns false, and changes nothing,
   * when the player holds none. Taking the last of the worn hat also takes it
   * off, here and when a talk hands it over. It is no save point.
   */
  spend(itemId: string): boolean;
  /**
   * Whether the map item belongs in the world: it was not picked up, and the
   * quest it belongs to, "" for none, is active.
   */
  itemShown(key: ItemKey, questId: string): boolean;
  /**
   * The player talks to a villager. First every active quest, in definition
   * order, whose step is to deliver to the villager hands over the items that
   * step needs; one the player holds too few for is skipped. Then the talk
   * itself counts, with the companion and the time of day.
   */
  talkTo(npc: string): void;
  /** The player enters the area with this id. */
  enterArea(id: string): void;
  /**
   * The player calms one grumpy of this kind. Only a defeat step that is the
   * current one counts it; nothing else remembers it.
   */
  defeatEnemy(enemyId: string): void;
  /**
   * The player clears the room of grumpies. Only a clear step that is the
   * current one counts it; nothing else remembers it.
   */
  clearRoom(roomId: string): void;
  /**
   * The player solves the puzzle. It stays solved, and a puzzle step for its id
   * that is the current one counts it. Solving it again changes nothing. It is
   * no save point of its own.
   */
  solvePuzzle(key: PuzzleKey): void;
  /** Whether the puzzle was solved. */
  puzzleSolved(key: PuzzleKey): boolean;
  /**
   * Opens the key door, which takes one key from the player, and returns
   * whether it is open. A door that is open already takes no key. Returns
   * false, and changes nothing, when the player holds no key. It is no save
   * point.
   */
  unlockDoor(key: ItemKey): boolean;
  /** Whether the key door was opened. */
  doorOpened(key: ItemKey): boolean;
  /** Cuts the bramble, which stays cut. Only the first time is a save point. */
  cutBramble(key: ItemKey): void;
  /** Whether the bramble was cut. */
  brambleCut(key: ItemKey): boolean;
  /**
   * Puts the sticker on the wall slot, in place of the one there; "" takes that
   * one down. A sticker may be on several slots. Throws, and changes nothing,
   * for a sticker that is not unlocked. It is a save point only when the slot's
   * sticker changes.
   */
  decorate(slot: ItemKey, sticker: string): void;
  /** The id of the sticker on the wall slot; undefined for an empty slot. */
  decoration(slot: ItemKey): string | undefined;
  /** Where every quest stands, in definition order. */
  questEntries(): Entry[];
  /** The ids of the unlocked stickers, in the order they were unlocked. */
  stickers(): string[];
  /**
   * Unlocks the sticker. Returns whether it is new; only then it is a save
   * point.
   */
  unlockSticker(id: string): boolean;
  /**
   * The player befriends the critter with this sticker: a species, whose id is
   * the sticker's, or a boss. The first time, the sticker is unlocked together
   * with its rewards: one of each item, which an active collect step counts,
   * and the weapon, "" for none. All of it is in place before any quest moves,
   * and then it is one save point. An item that the catalog does not know is
   * skipped. Every time, also the first, a befriend step for it that is the
   * current one counts it. Returns whether the sticker is new.
   */
  befriend(sticker: string, items: readonly string[], weapon: string): boolean;
  /**
   * Sets which ids are critter species, in place of those set before. Until it
   * is called there are none, so that no companion can be chosen.
   */
  setSpecies(ids: readonly string[]): void;
  /**
   * Has the species follow the player, in place of the one that did. Throws,
   * and changes nothing, for an id that is no species, such as a boss's
   * sticker, and for a species whose sticker is not unlocked. It is a save
   * point only when the companion changes.
   */
  setCompanion(species: string): void;
  /** Sends the companion home. It is a save point only if there was one. */
  clearCompanion(): void;
  /**
   * The ids of the weapons the player was given, in the order they were given.
   * The Stick, which is owned from the start, is among them only if it was
   * given.
   */
  weapons(): string[];
  /**
   * Gives the player the weapon. A new one ends the choice made with equip, so
   * that it is used at once. It is a save point only when it is new.
   */
  grantWeapon(id: string): void;
  /**
   * Puts the hat on the critter, in place of the one it wears. Throws, and
   * changes nothing, for an item that is no hat and for a hat the player does
   * not hold. It is a save point only when the worn hat changes.
   */
  wearHat(itemId: string): void;
  /**
   * Takes the worn hat off; the player still holds it. It is a save point only
   * if a hat was worn.
   */
  takeOffHat(): void;
  /** The item id of the worn hat; undefined for none. */
  hat(): string | undefined;
  /**
   * Chooses the weapon to use, in place of any chosen before. Throws an
   * InventoryError ("not-owned"), and changes nothing, for a weapon the player
   * does not own; the Stick is always owned. It is a save point only when the
   * choice changes.
   */
  equip(id: string): void;
  /**
   * What the player carries. Read it only: a change made on it directly is not
   * counted by any quest and tells of no save point.
   */
  inventory(): Inventory;
  /**
   * Has listener told about every move of a quest from now on, after the
   * listeners added before it. When it hears that a quest is completed, the
   * player already has the reward.
   */
  onChange(listener: (change: Change) => void): void;
  /**
   * Has listener called at every save point from now on, after the listeners
   * added before it. The save points are every move of a quest, after the
   * onChange listeners heard of it, and what the methods above name as one.
   * What happened is in place by then, so a save taken in listener holds it.
   */
  onSavePoint(listener: () => void): void;
  /**
   * What a save keeps of the session, for restoreSession. It is a copy, which
   * later play does not change.
   */
  snapshot(): SessionState;
}

/**
 * A new playthrough over the quests and the item catalog, or one that starts
 * from initial. Throws when initial has a quest on a step it does not have.
 * Without timeOfDay, a talk step that needs a time of day never counts a talk.
 */
export function createSession(
  quests: readonly Quest[],
  catalog: Catalog,
  initial: InitialTalkState = {},
  timeOfDay?: () => TimeOfDay,
): Session {
  const log = restoreQuestLog(quests, { quests: initial.quests });
  const { companion, items = {} } = initial;
  const start = { companion, items: Object.entries(items) };
  return sessionFrom(log, catalog, start, timeOfDay);
}

/**
 * The playthrough whose snapshot() is state, as read from a save, to play on
 * from there. The state may also be one v1 saved. What is absent or null in it
 * reads as empty, so a save from before something was kept has none of it. What
 * is listed twice is kept once; of a wall slot listed twice the last sticker
 * counts, and an empty one leaves the slot empty. A quest that is not among the
 * quests is dropped. Throws for what the game data cannot hold: an unknown quest
 * status, a quest step or count out of range, an item the catalog does not know,
 * a negative item count, a worn hat that is not a held hat, a chosen weapon
 * that is not owned and a field of the wrong JSON type. timeOfDay is as in createSession.
 */
export function restoreSession(
  quests: readonly Quest[],
  catalog: Catalog,
  state: unknown,
  timeOfDay?: () => TimeOfDay,
): Session {
  const contents = readSessionContents(state, catalog);
  const { quests: savedQuests } = state as { readonly quests?: unknown };
  const log = restoreQuestLog(quests, savedQuests ?? {});
  return sessionFrom(log, catalog, contents, timeOfDay);
}

/**
 * The session that starts with the log and with what start holds; what start
 * leaves out is empty. Throws for a worn hat that is not a held hat and a
 * chosen weapon that is not owned.
 */
function sessionFrom(
  log: QuestLog,
  catalog: Catalog,
  start: Partial<SessionContents>,
  timeOfDay?: () => TimeOfDay,
): Session {
  const inventory = new Inventory(
    catalog,
    Object.fromEntries(start.items ?? []),
  );
  const picked = byId(idOf, start.picked);
  const solved = byId(puzzleIdOf, start.solved);
  const opened = byId(idOf, start.opened);
  const cut = byId(idOf, start.cut);
  const decor = new Map<string, WallSticker>();
  for (const id of start.stickers ?? []) {
    inventory.unlockSticker(id);
  }
  for (const id of start.weapons ?? []) {
    inventory.grantWeapon(id);
  }
  if (start.companion !== undefined) {
    inventory.setCompanion(start.companion);
  }
  let species: ReadonlySet<string> = new Set();
  const listeners: ((change: Change) => void)[] = [];
  const saveListeners: (() => void)[] = [];

  const itemCount = (id: string) => inventory.count(id);

  function addItem(id: string): void {
    inventory.add(id, 1);
  }

  /**
   * Takes count of the item from the player, if there are that many to take. A
   * worn hat comes off with the last one, so that it is always a held one.
   */
  function takeItems(id: string, count: number): boolean {
    if (!inventory.has(id, count)) {
      return false;
    }
    inventory.remove(id, count);
    return true;
  }

  /** Throws for an item the catalog does not know; what names it in the error. */
  function requireKnown(itemId: string, what: string): void {
    if (!catalog.item(itemId)) {
      throw new Error(`${what}: unknown item`);
    }
  }

  /** The player gets one of the item, and the active collect steps count it. */
  function pickUp(itemId: string): void {
    addItem(itemId);
    countCollected(itemId);
  }

  function countCollected(itemId: string): void {
    report(log.handle({ kind: "item_collected", id: itemId }));
  }

  function savePoint(): void {
    for (const listener of saveListeners) {
      listener();
    }
  }

  function giveReward({ item, sticker }: Reward): void {
    // An unknown item is skipped, so that a mistake in a quest file does not
    // cost the player the sticker.
    if (catalog.item(item)) {
      addItem(item);
    }
    if (sticker) {
      inventory.unlockSticker(sticker);
    }
  }

  function report(changes: readonly Change[]): void {
    for (const change of changes) {
      if (change.kind === "completed") {
        giveReward(change.reward);
      }
      for (const listener of listeners) {
        listener(change);
      }
      savePoint();
    }
  }

  /**
   * Hands over what the quest has the player deliver to npc, if that is its
   * current step and the player holds enough.
   */
  function deliver(questId: string, npc: string): void {
    const progress = log.progress(questId);
    const step = progress && log.definition(questId)?.steps[progress.step];
    if (step?.type !== "deliver" || step.npc !== npc) {
      return;
    }
    const { item, count } = step;
    if (takeItems(item, count)) {
      report(
        log.handle({ kind: "item_delivered", id: item, to: npc, n: count }),
      );
    }
  }

  /** Puts the sticker on the wall slot; "" takes down the one there. */
  function hang(slot: ItemKey, sticker: string): void {
    if (sticker === "") {
      decor.delete(idOf(slot));
    } else {
      decor.set(idOf(slot), { slot, sticker });
    }
  }

  /** Throws, and changes nothing, for an item that is not a held hat. */
  function putOn(itemId: string): void {
    if (!catalog.isHat(itemId)) {
      throw new Error(`hat "${itemId}": not a hat`);
    }
    if (itemCount(itemId) < 1) {
      throw new Error(`hat "${itemId}": not held`);
    }
    inventory.wear(itemId);
  }

  for (const { slot, sticker } of start.decor ?? []) {
    hang(slot, sticker);
  }
  if (start.hat !== undefined) {
    putOn(start.hat);
  }
  if (start.weapon !== undefined) {
    inventory.equip(start.weapon);
  }

  return {
    questStatus: (id) => log.status(id),
    questStep: (id) => log.progress(id)?.step,
    canStart: (id) => log.canStart(id),
    startQuest(id) {
      const changes = log.startHolding(id, itemCount);
      savePoint();
      report(changes);
    },
    companion: () => inventory.companion(),
    itemCount,
    collect(key, itemId) {
      const what = `item "${itemId}" from map "${key.map}" object ${key.objectId}`;
      if (picked.has(idOf(key))) {
        throw new Error(`${what}: already picked up`);
      }
      requireKnown(itemId, what);
      picked.set(idOf(key), key);
      pickUp(itemId);
    },
    collectDrop(itemId) {
      requireKnown(itemId, `dropped item "${itemId}"`);
      pickUp(itemId);
    },
    give(itemId) {
      requireKnown(itemId, `given item "${itemId}"`);
      pickUp(itemId);
      savePoint();
    },
    spend: (itemId) => takeItems(itemId, 1),
    itemShown: (key, questId) =>
      !picked.has(idOf(key)) &&
      (questId === "" || log.status(questId) === "active"),
    talkTo(npc) {
      for (const questId of log.active()) {
        deliver(questId, npc);
      }
      report(
        log.handle({
          kind: "talked_to",
          id: npc,
          companion: inventory.companion(),
          time: timeOfDay?.(),
        }),
      );
    },
    enterArea(id) {
      report(log.handle({ kind: "entered_area", id }));
    },
    defeatEnemy(enemyId) {
      report(log.handle({ kind: "enemy_defeated", id: enemyId }));
    },
    clearRoom(roomId) {
      report(log.handle({ kind: "room_cleared", id: roomId }));
    },
    solvePuzzle(key) {
      if (solved.has(puzzleIdOf(key))) {
        return;
      }
      solved.set(puzzleIdOf(key), key);
      report(log.handle({ kind: "puzzle_solved", id: key.id }));
    },
    puzzleSolved: (key) => solved.has(puzzleIdOf(key)),
    unlockDoor(key) {
      if (opened.has(idOf(key))) {
        return true;
      }
      if (!takeItems(KEY_ITEM, 1)) {
        return false;
      }
      opened.set(idOf(key), key);
      return true;
    },
    doorOpened: (key) => opened.has(idOf(key)),
    cutBramble(key) {
      if (cut.has(idOf(key))) {
        return;
      }
      cut.set(idOf(key), key);
      savePoint();
    },
    brambleCut: (key) => cut.has(idOf(key)),
    decorate(slot, sticker) {
      if (sticker !== "" && !inventory.hasSticker(sticker)) {
        throw new Error(
          `sticker "${sticker}" on map "${slot.map}" object ${slot.objectId}: not unlocked`,
        );
      }
      if ((decor.get(idOf(slot))?.sticker ?? "") === sticker) {
        return;
      }
      hang(slot, sticker);
      savePoint();
    },
    decoration: (slot) => decor.get(idOf(slot))?.sticker,
    questEntries: () => log.entries(),
    stickers: () => inventory.stickers(),
    unlockSticker(id) {
      if (!inventory.unlockSticker(id)) {
        return false;
      }
      savePoint();
      return true;
    },
    befriend(sticker, rewards, weapon) {
      const isNew = inventory.unlockSticker(sticker);
      if (isNew) {
        const known = rewards.filter((id) => catalog.item(id));
        known.forEach(addItem);
        if (weapon) {
          inventory.grantWeapon(weapon);
        }
        known.forEach(countCollected);
        savePoint();
      }
      report(log.handle({ kind: "befriended", id: sticker }));
      return isNew;
    },
    setSpecies(ids) {
      species = new Set(ids);
    },
    setCompanion(id) {
      if (!species.has(id)) {
        throw new Error(`companion "${id}": not a critter species`);
      }
      if (!inventory.hasSticker(id)) {
        throw new Error(`companion "${id}": not befriended`);
      }
      if (inventory.companion() === id) {
        return;
      }
      inventory.setCompanion(id);
      savePoint();
    },
    clearCompanion() {
      if (inventory.companion() === undefined) {
        return;
      }
      inventory.clearCompanion();
      savePoint();
    },
    weapons: () => inventory.weapons(),
    grantWeapon(id) {
      if (inventory.weapons().includes(id)) {
        return;
      }
      inventory.grantWeapon(id);
      savePoint();
    },
    wearHat(itemId) {
      if (inventory.hat() === itemId) {
        return;
      }
      putOn(itemId);
      savePoint();
    },
    takeOffHat() {
      if (inventory.hat() === undefined) {
        return;
      }
      inventory.takeOffHat();
      savePoint();
    },
    hat: () => inventory.hat(),
    equip(id) {
      if (inventory.chosenWeapon() === id) {
        return;
      }
      inventory.equip(id);
      savePoint();
    },
    inventory: () => inventory,
    onChange(listener) {
      listeners.push(listener);
    },
    onSavePoint(listener) {
      saveListeners.push(listener);
    },
    snapshot: () =>
      toSessionState(snapshot(log), {
        items: inventory.items().map(({ item, count }) => [item.id, count]),
        stickers: inventory.stickers(),
        companion: inventory.companion(),
        weapons: inventory.weapons(),
        weapon: inventory.chosenWeapon(),
        hat: inventory.hat(),
        picked: picked.values(),
        solved: solved.values(),
        opened: opened.values(),
        cut: cut.values(),
        decor: decor.values(),
      }),
  };
}

/** The keys by their id, each id once. */
function byId<Key>(
  id: (key: Key) => string,
  keys: Iterable<Key> = [],
): Map<string, Key> {
  return new Map([...keys].map((key) => [id(key), key]));
}

/** One text per key, since a Map compares objects by identity. */
function idOf({ map, objectId }: ItemKey): string {
  return `${objectId} ${map}`;
}

/** As idOf, for a puzzle; both parts are free text, so they are quoted. */
function puzzleIdOf({ map, id }: PuzzleKey): string {
  return JSON.stringify([map, id]);
}
