import { Fields } from "../content/fields";
import type { Quest } from "./definition";
import { createQuestLog, needOf } from "./log";
import type { QuestLog, StartedQuest } from "./log";

/**
 * Where every started quest of a log stands, by quest id. Quests that are not
 * started are left out. It is a plain JSON value in the shape v1 saves, whose
 * saves leave out a step or count of 0.
 */
export interface QuestLogState {
  readonly quests: Readonly<Record<string, StartedQuest>>;
}

/** The state of the log with these entries, for restoreQuestLog. */
export function snapshot(log: Pick<QuestLog, "entries">): QuestLogState {
  const quests: Record<string, StartedQuest> = {};
  for (const { quest, status, step, count } of log.entries()) {
    if (status === "active") {
      quests[quest.id] = { status, step, count };
    } else if (status === "done") {
      quests[quest.id] = { status };
    }
  }
  return { quests };
}

/**
 * A log over the quests that stands where the state says, with every other
 * quest not started. The state is a QuestLogState as read from a save. An entry
 * for an id that is not among the quests is dropped, so removing a quest from
 * the data does not break old saves. Throws for an unknown status, a step
 * outside an active quest's steps, a count outside 0 to one less than that step
 * needs and a field of the wrong JSON type.
 */
export function restoreQuestLog(
  quests: readonly Quest[],
  state: unknown,
): QuestLog {
  const byId = new Map(quests.map((quest) => [quest.id, quest]));
  const started = new Map<string, StartedQuest>();
  const saved = new Fields(state, "quest log").object("quests");
  for (const id of saved.names()) {
    const quest = byId.get(id);
    if (quest) {
      started.set(id, readStarted(quest, saved.object(id)));
    }
  }
  return createQuestLog(quests, started);
}

function readStarted({ id, steps }: Quest, fields: Fields): StartedQuest {
  const status = fields.text("status");
  if (status === "done") {
    return { status };
  }
  if (status !== "active") {
    throw new Error(`quest "${id}": unknown status "${status}"`);
  }
  const step = fields.wholeNumber("step");
  if (step < 0 || step >= steps.length) {
    throw new Error(
      `quest "${id}": step ${step} outside its ${steps.length} steps`,
    );
  }
  const count = fields.wholeNumber("count");
  const most = needOf(steps[step]) - 1;
  if (count < 0 || count > most) {
    throw new Error(
      `quest "${id}": step ${step}: count ${count} outside 0 to ${most}`,
    );
  }
  return { status, step, count };
}
