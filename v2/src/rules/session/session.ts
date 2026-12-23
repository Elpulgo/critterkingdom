import type { TimeOfDay } from "../critter/species";
import type { Catalog } from "../inventory/catalog";
import type { Quest, Reward } from "../quest/definition";
import type { Change, Entry } from "../quest/log";
import { restoreQuestLog } from "../quest/state";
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
 * One playthrough: the quest log, the items the player holds, the unlocked
 * stickers, and what changed in the world: the map items picked up, the puzzles
 * solved, the key doors opened, the brambles cut and the stickers on the walls.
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
   * when the player holds none. It is no save point.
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
  const items = new Map(Object.entries(initial.items ?? {}));
  const picked = new Set<string>();
  const solved = new Set<string>();
  const opened = new Set<string>();
  const cut = new Set<string>();
  const decor = new Map<string, string>();
  const stickers = new Set<string>();
  const listeners: ((change: Change) => void)[] = [];
  const saveListeners: (() => void)[] = [];

  const itemCount = (id: string) => items.get(id) ?? 0;

  function addItem(id: string): void {
    items.set(id, itemCount(id) + 1);
  }

  /** Takes one of the item from the player, if there is one to take. */
  function spend(id: string): boolean {
    const held = itemCount(id);
    if (held < 1) {
      return false;
    }
    items.set(id, held - 1);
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
      stickers.add(sticker);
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
    const held = itemCount(item);
    if (held < count) {
      return;
    }
    items.set(item, held - count);
    report(log.handle({ kind: "item_delivered", id: item, to: npc, n: count }));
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
    companion: () => initial.companion,
    itemCount,
    collect(key, itemId) {
      const what = `item "${itemId}" from map "${key.map}" object ${key.objectId}`;
      if (picked.has(idOf(key))) {
        throw new Error(`${what}: already picked up`);
      }
      requireKnown(itemId, what);
      picked.add(idOf(key));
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
    spend,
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
          companion: initial.companion,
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
      solved.add(puzzleIdOf(key));
      report(log.handle({ kind: "puzzle_solved", id: key.id }));
    },
    puzzleSolved: (key) => solved.has(puzzleIdOf(key)),
    unlockDoor(key) {
      if (opened.has(idOf(key))) {
        return true;
      }
      if (!spend(KEY_ITEM)) {
        return false;
      }
      opened.add(idOf(key));
      return true;
    },
    doorOpened: (key) => opened.has(idOf(key)),
    cutBramble(key) {
      if (cut.has(idOf(key))) {
        return;
      }
      cut.add(idOf(key));
      savePoint();
    },
    brambleCut: (key) => cut.has(idOf(key)),
    decorate(slot, sticker) {
      if (sticker !== "" && !stickers.has(sticker)) {
        throw new Error(
          `sticker "${sticker}" on map "${slot.map}" object ${slot.objectId}: not unlocked`,
        );
      }
      const id = idOf(slot);
      if ((decor.get(id) ?? "") === sticker) {
        return;
      }
      if (sticker === "") {
        decor.delete(id);
      } else {
        decor.set(id, sticker);
      }
      savePoint();
    },
    decoration: (slot) => decor.get(idOf(slot)),
    questEntries: () => log.entries(),
    stickers: () => [...stickers],
    unlockSticker(id) {
      if (stickers.has(id)) {
        return false;
      }
      stickers.add(id);
      savePoint();
      return true;
    },
    onChange(listener) {
      listeners.push(listener);
    },
    onSavePoint(listener) {
      saveListeners.push(listener);
    },
  };
}

/** One text per key, since a Set compares objects by identity. */
function idOf({ map, objectId }: ItemKey): string {
  return `${objectId} ${map}`;
}

/** As idOf, for a puzzle; both parts are free text, so they are quoted. */
function puzzleIdOf({ map, id }: PuzzleKey): string {
  return JSON.stringify([map, id]);
}
