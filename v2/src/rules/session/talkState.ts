import { Catalog } from "../inventory/catalog";
import type { Quest } from "../quest/definition";
import type { QuestStatus } from "../quest/log";
import { createSession } from "./session";

/** The game state that villagers' dialogues ask about and change. */
export interface TalkState {
  /** Where the quest stands; undefined for an unknown quest. */
  questStatus(id: string): QuestStatus | undefined;
  /**
   * The step an active quest is on, counted from 0; undefined for a quest that
   * is not active.
   */
  questStep(id: string): number | undefined;
  /** Whether startQuest would start the quest now. */
  canStart(id: string): boolean;
  /**
   * Makes a quest that is not started active on its first step. Throws, and
   * changes nothing, for an unknown, active or done quest, and while as many
   * quests of its kind, main or side, are active as may be.
   */
  startQuest(id: string): void;
  /** The species that follows the player; undefined for none. */
  companion(): string | undefined;
  /** How many of the item the player holds. */
  itemCount(id: string): number;
}

/** What a talk state starts from; what is left out is as in a new game. */
export interface InitialTalkState {
  /** The started quests by id; a step left out is the first one. */
  readonly quests?: Readonly<
    Record<
      string,
      | { readonly status: "active"; readonly step?: number }
      | { readonly status: "done" }
    >
  >;
  /** The species that follows the player until another is chosen. */
  readonly companion?: string;
  /** How many the player holds of each item, by item id. */
  readonly items?: Readonly<Record<string, number>>;
}

/**
 * A talk state kept in memory, over the given quests: a session that knows no
 * items, so nothing can be picked up and a quest's reward item is not given.
 */
export function createTalkState(
  quests: readonly Quest[],
  initial: InitialTalkState = {},
): TalkState {
  return createSession(quests, new Catalog(new Map()), initial);
}
