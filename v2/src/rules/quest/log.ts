import type { TimeOfDay } from "../critter/species";
import type { Quest, Reward, Step } from "./definition";

/**
 * Something that happened in the game. Each step type listens to one kind, and
 * id is what that step names: the NPC, area, item, species, hidden thing, room
 * or grumpy kind.
 */
export type QuestEvent =
  | {
      readonly kind: "talked_to";
      readonly id: string;
      /** The species that followed the player; left out for none. */
      readonly companion?: string;
      /** When it happened; left out when unknown. */
      readonly time?: TimeOfDay;
    }
  | {
      readonly kind: "item_delivered";
      readonly id: string;
      /** The NPC who received the item. */
      readonly to: string;
      /** How many; left out or below 1 it counts as 1. */
      readonly n?: number;
    }
  | {
      readonly kind: "item_collected" | "enemy_defeated";
      readonly id: string;
      /** How many; left out or below 1 it counts as 1. */
      readonly n?: number;
    }
  | {
      readonly kind:
        | "entered_area"
        | "befriended"
        | "hidden_found"
        | "puzzle_solved"
        | "room_cleared";
      readonly id: string;
    };

/** Where a quest stands for the player. */
export type QuestStatus = "not_started" | "active" | "done";

/** A step of a quest and how far it has come. */
export interface QuestProgress {
  /** The index of the step. */
  readonly step: number;
  /** The step's counter, from 0 to need. */
  readonly count: number;
  /** How many the step needs; 1 on a step that is not counted. */
  readonly need: number;
}

/**
 * How one quest moved on one event, with the step it is on afterwards.
 *
 * - progressed: the step's counter went up, but the step is not finished
 * - step_advanced: a step was finished and the quest is on the next one
 * - completed: the last step was finished; it stays the step, with a full count
 */
export type Change = QuestProgress & { readonly quest: string } & (
    | { readonly kind: "progressed" | "step_advanced" }
    | { readonly kind: "completed"; readonly reward: Reward }
  );

/**
 * Where one quest of the log stands: on its first step at 0 when it is not
 * started, and on its last step with a full count when it is done.
 */
export interface Entry extends QuestProgress {
  readonly quest: Quest;
  readonly status: QuestStatus;
}

/** Where a started quest stands, for a log that does not start out new. */
export type StartedQuest =
  | {
      readonly status: "active";
      /** The index of the current step. */
      readonly step: number;
      /** The step's counter, from 0 to one less than it needs. */
      readonly count: number;
    }
  | { readonly status: "done" };

/** The player's quest log: a fixed set of quests and where each one stands. */
export interface QuestLog {
  /**
   * Makes a quest that is not started active on its first step. Throws, and
   * changes nothing, for an unknown, active or done quest, and while as many
   * quests of its kind, main or side, are active as may be.
   */
  start(id: string): void;
  /**
   * Starts a quest as start does. If its first step counts held items, it
   * starts with those: held tells how many of an item the player holds, and is
   * asked only for such a step. Returns how that moved the quest, if it did.
   */
  startHolding(id: string, held: (item: string) => number): Change[];
  /** Whether start would start the quest now. */
  canStart(id: string): boolean;
  /**
   * Tells the current step of every active quest what happened. Returns one
   * change per quest that moved, in definition order; a quest moves at most one
   * step, and what a step has no need for is not carried over to the next.
   */
  handle(event: QuestEvent): Change[];
  /** Where the quest stands; undefined for an unknown quest. */
  status(id: string): QuestStatus | undefined;
  /** The step an active quest is on; undefined for any other quest. */
  progress(id: string): QuestProgress | undefined;
  /** The ids of the active quests, in definition order. */
  active(): string[];
  /** Every quest, in definition order. */
  entries(): Entry[];
  /** The quest with this id; undefined when the log has none. */
  definition(id: string): Quest | undefined;
}

/** How many quests of each kind may be active at the same time. */
const MAX_ACTIVE = { main: 1, side: 2 } as const;

/** Where one quest stands. A done quest stays on its last step, full. */
interface Standing {
  readonly quest: Quest;
  status: QuestStatus;
  step: number;
  count: number;
}

/**
 * A log over the quests, whose ids are unique. Those in started, by id, stand
 * where it says, which must be a place their steps have; the others are not
 * started.
 */
export function createQuestLog(
  quests: readonly Quest[],
  started: ReadonlyMap<string, StartedQuest> = new Map(),
): QuestLog {
  const standings = new Map<string, Standing>(
    quests.map((quest) => [quest.id, standingOf(quest, started.get(quest.id))]),
  );

  function activeStandings(): Standing[] {
    return [...standings.values()].filter(({ status }) => status === "active");
  }

  /** The quest's standing if it can start now, otherwise why it cannot. */
  function startable(id: string): Standing | string {
    const standing = standings.get(id);
    if (!standing) {
      return "unknown quest";
    }
    if (standing.status !== "not_started") {
      return `already ${standing.status}`;
    }
    const { main } = standing.quest;
    const kind = main ? "main" : "side";
    const active = activeStandings().filter(({ quest }) => quest.main === main);
    return active.length >= MAX_ACTIVE[kind]
      ? `too many active ${kind} quests`
      : standing;
  }

  function start(id: string): Standing {
    const standing = startable(id);
    if (typeof standing === "string") {
      throw new Error(`quest "${id}": ${standing}`);
    }
    standing.status = "active";
    return standing;
  }

  return {
    start(id) {
      start(id);
    },
    startHolding(id, held) {
      const standing = start(id);
      const { countHeld, item } = currentStep(standing);
      const amount = countHeld ? held(item) : 0;
      return amount > 0 ? [advance(standing, amount)] : [];
    },
    canStart: (id) => typeof startable(id) !== "string",
    handle: (event) =>
      activeStandings()
        .filter((standing) => matches(currentStep(standing), event))
        .map((standing) => advance(standing, amountOf(event))),
    status: (id) => standings.get(id)?.status,
    progress(id) {
      const standing = standings.get(id);
      return standing?.status === "active" ? progressOf(standing) : undefined;
    },
    active: () => activeStandings().map(({ quest }) => quest.id),
    entries: () =>
      [...standings.values()].map((standing) => ({
        quest: standing.quest,
        status: standing.status,
        ...progressOf(standing),
      })),
    definition: (id) => standings.get(id)?.quest,
  };
}

function standingOf(quest: Quest, started?: StartedQuest): Standing {
  switch (started?.status) {
    case undefined:
      return { quest, status: "not_started", step: 0, count: 0 };
    case "active":
      return { quest, ...started };
    case "done": {
      const last = quest.steps.length - 1;
      return {
        quest,
        status: "done",
        step: last,
        count: needOf(quest.steps[last]),
      };
    }
  }
}

/** How many the step needs; 1 on a step that is not counted. */
export function needOf(step: Step): number {
  // Only a counted step has a count.
  return step.count || 1;
}

function currentStep({ quest, step }: Standing): Step {
  return quest.steps[step];
}

function progressOf(standing: Standing): QuestProgress {
  const { step, count } = standing;
  return { step, count, need: needOf(currentStep(standing)) };
}

/**
 * Adds amount to the counter of the active quest's step, up to what it needs,
 * and moves the quest on when the step is full.
 */
function advance(standing: Standing, amount: number): Change {
  const { quest } = standing;
  const { need } = progressOf(standing);
  standing.count = Math.min(standing.count + amount, need);
  if (standing.count < need) {
    return { quest: quest.id, kind: "progressed", ...progressOf(standing) };
  }
  if (standing.step + 1 < quest.steps.length) {
    standing.step++;
    standing.count = 0;
    return { quest: quest.id, kind: "step_advanced", ...progressOf(standing) };
  }
  standing.status = "done";
  return {
    quest: quest.id,
    kind: "completed",
    ...progressOf(standing),
    reward: quest.reward,
  };
}

/** Whether the event is the one the step waits for. */
function matches(step: Step, event: QuestEvent): boolean {
  switch (step.type) {
    case "talk":
      return (
        event.kind === "talked_to" &&
        event.id === step.npc &&
        (!step.companion || event.companion === step.companion) &&
        (!step.time || event.time === step.time)
      );
    case "goto":
      return event.kind === "entered_area" && event.id === step.target;
    case "collect":
      return event.kind === "item_collected" && event.id === step.item;
    case "deliver":
      return (
        event.kind === "item_delivered" &&
        event.id === step.item &&
        event.to === step.npc
      );
    case "befriend":
      return event.kind === "befriended" && event.id === step.critter;
    case "find":
      return event.kind === "hidden_found" && event.id === step.target;
    case "puzzle":
      return event.kind === "puzzle_solved" && event.id === step.room;
    case "defeat":
      return event.kind === "enemy_defeated" && event.id === step.enemy;
    case "clear":
      return event.kind === "room_cleared" && event.id === step.room;
  }
}

/** How many the event counts for. */
function amountOf(event: QuestEvent): number {
  return "n" in event ? Math.max(1, event.n ?? 1) : 1;
}
