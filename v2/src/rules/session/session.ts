import type { TimeOfDay } from "../critter/species";
import type { Catalog } from "../inventory/catalog";
import { Inventory } from "../inventory/inventory";
import type { Quest, Reward } from "../quest/definition";
import type { Change, Entry, QuestLog } from "../quest/log";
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
 * One playthrough: the quest log, what the player carries and the map items
 * already picked up.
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
   * Picks up an item that a pot left behind: it counts as collect says, but it
   * is no map item, so nothing is remembered as picked up. Throws an
   * InventoryError ("unknown-item"), and changes nothing, for an item that the
   * catalog does not know.
   */
  collectDrop(itemId: string): void;
  /**
   * Whether the map item belongs in the world: it was not picked up, and the
   * quest it belongs to, "" for none, is active.
   */
  itemShown(key: ItemKey, questId: string): boolean;
  /** The map items picked up so far, sorted by map name and then object id. */
  picked(): ItemKey[];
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
  /**
   * What the player carries. Read it only: a change made on it directly is not
   * counted by any quest and tells of no save point.
   */
  inventory(): Inventory;
  /** The ids of the unlocked stickers, in the order they were unlocked. */
  stickers(): string[];
  /**
   * Puts the held hat on, in place of any worn before. Throws an
   * InventoryError, and changes nothing, for an item that is no hat
   * ("not-a-hat") and for a hat the player holds none of ("not-enough").
   */
  wearHat(id: string): void;
  /** Takes the worn hat off, if any; the player still holds it. */
  takeOffHat(): void;
  /**
   * Chooses the weapon to use, in place of any chosen before. Throws an
   * InventoryError ("not-owned"), and changes nothing, for a weapon the player
   * does not own; the Stick is always owned.
   */
  equip(id: string): void;
  /**
   * Has listener told about every move of a quest from now on, after the
   * listeners added before it. When it hears that a quest is completed, the
   * player already has the reward.
   */
  onChange(listener: (change: Change) => void): void;
  /**
   * Has listener called at every save point from now on, after the listeners
   * added before it. There is one for each quest that starts, each change that
   * onChange tells of, each map item picked up and each change of the worn hat
   * or the chosen weapon, once it is in place. So a map item that moves a quest gives two, and a drop
   * gives one only when it moves a quest.
   */
  onSavePoint(listener: () => void): void;
}

/**
 * A new playthrough over the quests and the item catalog, or one that starts
 * from initial. Throws when initial has a quest on a step it does not have; its
 * item counts are not checked, and one for an item that is not in the catalog
 * can be asked for but not handed over.
 * Without timeOfDay, a talk step that needs a time of day never counts a talk.
 */
export function createSession(
  quests: readonly Quest[],
  catalog: Catalog,
  initial: InitialTalkState = {},
  timeOfDay?: () => TimeOfDay,
): Session {
  const log = restoreQuestLog(quests, { quests: initial.quests });
  const inventory = new Inventory(catalog, initial.items);
  if (initial.companion !== undefined) {
    inventory.setCompanion(initial.companion);
  }
  return sessionFrom({ log, inventory, picked: [] }, catalog, timeOfDay);
}

/** What a playthrough is made of. */
export interface SessionParts {
  readonly log: QuestLog;
  readonly inventory: Inventory;
  /** The map items already picked up; one listed twice counts once. */
  readonly picked: readonly ItemKey[];
}

/**
 * The playthrough that goes on from the parts. It takes over the log and the
 * inventory, which must be over the same catalog; timeOfDay is as createSession
 * says.
 */
export function sessionFrom(
  { log, inventory, picked: alreadyPicked }: SessionParts,
  catalog: Catalog,
  timeOfDay?: () => TimeOfDay,
): Session {
  const picked = new Map(alreadyPicked.map((key) => [idOf(key), key]));
  const changeListeners: ((change: Change) => void)[] = [];
  const saveListeners: (() => void)[] = [];

  const itemCount = (id: string) => inventory.count(id);

  function savePoint(): void {
    for (const listener of saveListeners) {
      listener();
    }
  }

  function giveReward({ item, sticker }: Reward): void {
    // An unknown item is skipped, so that a mistake in a quest file does not
    // cost the player the sticker.
    if (catalog.item(item)) {
      inventory.add(item, 1);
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
      for (const listener of changeListeners) {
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
    if (!inventory.has(item, count)) {
      return;
    }
    inventory.remove(item, count);
    report(log.handle({ kind: "item_delivered", id: item, to: npc, n: count }));
  }

  return {
    questStatus: (id) => log.status(id),
    questStep: (id) => log.progress(id)?.step,
    canStart: (id) => log.canStart(id),
    startQuest(id) {
      report(log.startHolding(id, itemCount));
      savePoint();
    },
    companion: () => inventory.companion(),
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
      inventory.add(itemId, 1);
      picked.set(idOf(key), key);
      report(log.handle({ kind: "item_collected", id: itemId }));
      savePoint();
    },
    collectDrop(itemId) {
      inventory.add(itemId, 1);
      report(log.handle({ kind: "item_collected", id: itemId }));
    },
    itemShown: (key, questId) =>
      !picked.has(idOf(key)) &&
      (questId === "" || log.status(questId) === "active"),
    picked: () => [...picked.values()].sort(byMapThenObject),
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
    questEntries: () => log.entries(),
    inventory: () => inventory,
    stickers: () => inventory.stickers(),
    wearHat(id) {
      if (inventory.hat() === id) {
        return;
      }
      inventory.wear(id);
      savePoint();
    },
    takeOffHat() {
      if (inventory.hat() === undefined) {
        return;
      }
      inventory.takeOffHat();
      savePoint();
    },
    equip(id) {
      if (inventory.chosenWeapon() === id) {
        return;
      }
      inventory.equip(id);
      savePoint();
    },
    onChange(listener) {
      changeListeners.push(listener);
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

function byMapThenObject(a: ItemKey, b: ItemKey): number {
  if (a.map !== b.map) {
    return a.map < b.map ? -1 : 1;
  }
  return a.objectId - b.objectId;
}
