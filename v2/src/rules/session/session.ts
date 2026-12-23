import type { TimeOfDay } from "../critter/species";
import type { Catalog } from "../inventory/catalog";
import type { Quest, Reward } from "../quest/definition";
import type { Change, Entry } from "../quest/log";
import { restoreQuestLog } from "../quest/state";
import type { InitialTalkState, TalkState } from "./talkState";

/** One item object of one map. */
export interface ItemKey {
  /** The map's name. */
  readonly map: string;
  /** The id of the object in the map file. */
  readonly objectId: number;
}

/**
 * One playthrough: the quest log, the items the player holds, the map items
 * already picked up and the unlocked stickers.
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
  const stickers = new Set<string>();
  const listeners: ((change: Change) => void)[] = [];
  const saveListeners: (() => void)[] = [];

  const itemCount = (id: string) => items.get(id) ?? 0;

  function addItem(id: string): void {
    items.set(id, itemCount(id) + 1);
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
    spend(itemId) {
      const held = itemCount(itemId);
      if (held < 1) {
        return false;
      }
      items.set(itemId, held - 1);
      return true;
    },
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
