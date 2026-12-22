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
  /**
   * The player talks to a villager. First every active quest, in definition
   * order, whose step is to deliver to the villager hands over the items that
   * step needs; one the player holds too few for is skipped. Then the talk
   * itself counts, with the companion and the time of day.
   */
  talkTo(npc: string): void;
  /** The player enters the area with this id. */
  enterArea(id: string): void;
  /** Where every quest stands, in definition order. */
  questEntries(): Entry[];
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
    questEntries: () => log.entries(),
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
