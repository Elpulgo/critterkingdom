import { Fields } from "../content/fields";
import { isTimeOfDay } from "../critter/species";
import type { TimeOfDay } from "../critter/species";
import type { Actions, Conditions } from "../dialogue/runner";
import type { TalkState } from "./talkState";

/**
 * What the conditions and actions in the dialogue files mean, over the state
 * they ask about and change. A condition is one of:
 *
 * - {"quest": id, "is": "not_started"}: the quest has not been started
 * - {"quest": id, "is": "available"}: not started, and it can start now
 * - {"quest": id, "is": "active"}: the player is working on the quest; with
 *   "step": n only while it is on step n, counted from 0
 * - {"quest": id, "is": "done"}: the quest is finished
 * - {"companion": id}: that species follows the player
 * - {"holds": id, "count": n}: the player holds at least n of the item
 * - {"time": "day"} or {"time": "night"}: it is that time of day
 *
 * The one action is {"startQuest": id}, which starts the quest. Anything else,
 * such as another key, an empty id or an unknown quest, throws an error that
 * names the condition's or action's JSON, and so does an action that the state
 * refuses.
 */
export function talkRules(
  state: TalkState,
  timeOfDay: () => TimeOfDay,
): Conditions & Actions {
  return {
    holds(condition) {
      const owner = `condition ${JSON.stringify(condition)}`;
      const fields = new Fields(condition, owner);
      if (fields.has("quest")) {
        allowOnly(fields, ["quest", "is", "step"], owner);
        return questHolds(fields, state, owner);
      }
      if (fields.has("companion")) {
        allowOnly(fields, ["companion"], owner);
        return state.companion() === idOf(fields, "companion", owner);
      }
      if (fields.has("holds")) {
        allowOnly(fields, ["holds", "count"], owner);
        const count = fields.wholeNumber("count");
        if (count < 1) {
          throw new Error(`${owner}: "count" must be at least 1`);
        }
        return state.itemCount(idOf(fields, "holds", owner)) >= count;
      }
      if (fields.has("time")) {
        allowOnly(fields, ["time"], owner);
        const time = fields.text("time");
        if (!isTimeOfDay(time)) {
          throw new Error(
            `${owner}: unknown time "${time}", want "day" or "night"`,
          );
        }
        return timeOfDay() === time;
      }
      throw new Error(
        `${owner}: no "quest", "companion", "holds" or "time" to ask about`,
      );
    },

    do(action) {
      const owner = `action ${JSON.stringify(action)}`;
      const fields = new Fields(action, owner);
      allowOnly(fields, ["startQuest"], owner);
      const id = idOf(fields, "startQuest", owner);
      try {
        state.startQuest(id);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`${owner}: ${reason}`, { cause: error });
      }
    },
  };
}

function questHolds(fields: Fields, state: TalkState, owner: string): boolean {
  const id = idOf(fields, "quest", owner);
  const status = state.questStatus(id);
  if (status === undefined) {
    throw new Error(`${owner}: unknown quest "${id}"`);
  }
  const is = fields.text("is");
  if (fields.has("step") && is !== "active") {
    throw new Error(`${owner}: "step" only goes with "is": "active"`);
  }
  switch (is) {
    case "not_started":
    case "done":
      return status === is;
    case "available":
      return state.canStart(id);
    case "active": {
      if (!fields.has("step")) {
        return status === "active";
      }
      const step = fields.wholeNumber("step");
      if (step < 0) {
        throw new Error(`${owner}: negative step`);
      }
      return state.questStep(id) === step;
    }
    default:
      throw new Error(`${owner}: unknown "is" value "${is}"`);
  }
}

/** The id in the named field; throws when it is missing or empty. */
function idOf(fields: Fields, name: string, owner: string): string {
  const id = fields.text(name);
  if (!id) {
    throw new Error(`${owner}: no "${name}"`);
  }
  return id;
}

/** Throws when the element has a key that does not go with its kind. */
function allowOnly(
  fields: Fields,
  allowed: readonly string[],
  owner: string,
): void {
  const other = fields.names().find((name) => !allowed.includes(name));
  if (other !== undefined) {
    throw new Error(
      `${owner}: "${other}" is unknown or does not go with "${allowed[0]}"`,
    );
  }
}
