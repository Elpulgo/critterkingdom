import type { Catalog } from "../inventory/catalog";
import type { Quest, Reward } from "../quest/definition";
import type { Change } from "../quest/log";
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
   */
  startQuest(id: string): void;
  /**
   * Picks up a map item: the player holds one more of it, and an active collect
   * step for it counts it. Throws, and changes nothing, for a map item picked
   * before and for an item that the catalog does not know.
   */
  collect(key: ItemKey, itemId: string): void;
  /**
   * Whether the map item belongs in the world: it was not picked up, and the
   * quest it belongs to, "" for none, is active.
   */
  itemShown(key: ItemKey, questId: string): boolean;
  /** The ids of the unlocked stickers, in the order they were unlocked. */
  stickers(): string[];
  /**
   * Has listener told about every move of a quest from now on, after the
   * listeners added before it. When it hears that a quest is completed, the
   * player already has the reward.
   */
  onChange(listener: (change: Change) => void): void;
}

/**
 * A new playthrough over the quests and the item catalog, or one that starts
 * from initial. Throws when initial has a quest on a step it does not have.
 */
export function createSession(
  quests: readonly Quest[],
  catalog: Catalog,
  initial: InitialTalkState = {},
): Session {
  const log = restoreQuestLog(quests, { quests: initial.quests });
  const items = new Map(Object.entries(initial.items ?? {}));
  const picked = new Set<string>();
  const stickers = new Set<string>();
  const listeners: ((change: Change) => void)[] = [];

  const itemCount = (id: string) => items.get(id) ?? 0;

  function addItem(id: string): void {
    items.set(id, itemCount(id) + 1);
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
    }
  }

  return {
    questStatus: (id) => log.status(id),
    questStep: (id) => log.progress(id)?.step,
    canStart: (id) => log.canStart(id),
    startQuest(id) {
      report(log.startHolding(id, itemCount));
    },
    companion: () => initial.companion,
    itemCount,
    collect(key, itemId) {
      const refuse = (reason: string) =>
        new Error(
          `item "${itemId}" from map "${key.map}" object ${key.objectId}: ${reason}`,
        );
      if (picked.has(idOf(key))) {
        throw refuse("already picked up");
      }
      if (!catalog.item(itemId)) {
        throw refuse("unknown item");
      }
      addItem(itemId);
      picked.add(idOf(key));
      report(log.handle({ kind: "item_collected", id: itemId }));
    },
    itemShown: (key, questId) =>
      !picked.has(idOf(key)) &&
      (questId === "" || log.status(questId) === "active"),
    stickers: () => [...stickers],
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

/** One text per key, since a Set compares objects by identity. */
function idOf({ map, objectId }: ItemKey): string {
  return `${objectId} ${map}`;
}
