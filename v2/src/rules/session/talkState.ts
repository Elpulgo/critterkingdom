import type { Quest } from "../quest/definition";

/** Where a quest stands for the player. */
export type QuestStatus = "not_started" | "active" | "done";

/**
 * The game state that villagers' dialogues ask about and change. Quest
 * progress, items and companions are not in v2 yet; the systems that bring them
 * can stand behind this interface.
 */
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
  readonly companion?: string;
  /** How many the player holds of each item, by item id. */
  readonly items?: Readonly<Record<string, number>>;
}

/** How many quests of each kind may be active at the same time. */
const MAX_ACTIVE = { main: 1, side: 2 } as const;

/** A talk state kept in memory, over the given quests. */
export function createTalkState(
  quests: readonly Quest[],
  initial: InitialTalkState = {},
): TalkState {
  const known = new Map(quests.map((quest) => [quest.id, quest]));
  const started = new Map(Object.entries(initial.quests ?? {}));
  const items = new Map(Object.entries(initial.items ?? {}));

  function questStatus(id: string): QuestStatus | undefined {
    return known.has(id)
      ? (started.get(id)?.status ?? "not_started")
      : undefined;
  }

  /** Why the quest cannot start now; undefined when it can. */
  function refusal(id: string): string | undefined {
    const quest = known.get(id);
    if (!quest) {
      return "unknown quest";
    }
    const status = questStatus(id);
    if (status !== "not_started") {
      return `already ${status}`;
    }
    const active = [...known.values()].filter(
      (other) =>
        other.main === quest.main && questStatus(other.id) === "active",
    );
    const kind = quest.main ? "main" : "side";
    return active.length >= MAX_ACTIVE[kind]
      ? `too many active ${kind} quests`
      : undefined;
  }

  return {
    questStatus,
    questStep(id) {
      const quest = known.has(id) ? started.get(id) : undefined;
      return quest?.status === "active" ? (quest.step ?? 0) : undefined;
    },
    canStart: (id) => refusal(id) === undefined,
    startQuest(id) {
      const reason = refusal(id);
      if (reason) {
        throw new Error(`quest "${id}": ${reason}`);
      }
      started.set(id, { status: "active", step: 0 });
    },
    companion: () => initial.companion,
    itemCount: (id) => items.get(id) ?? 0,
  };
}
