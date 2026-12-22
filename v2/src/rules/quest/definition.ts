import { Fields } from "../content/fields";
import type { Translated } from "../content/fields";
import { isTimeOfDay } from "../critter/species";
import type { TimeOfDay } from "../critter/species";

/**
 * The kind of thing a quest step asks the player to do.
 *
 * - talk: talk to an NPC
 * - goto: go to an area
 * - collect: pick up a number of an item
 * - deliver: hand a number of an item to an NPC
 * - befriend: befriend a critter
 * - find: find a hidden thing
 * - puzzle: solve a puzzle room
 * - defeat: calm a number of grumpies of a kind
 * - clear: clear a room of grumpies
 */
export type StepType = keyof typeof STEP_TYPES;

/** The ids each step type needs, and whether it has a count. */
const STEP_TYPES = {
  talk: { needs: ["npc"], counted: false },
  goto: { needs: ["target"], counted: false },
  collect: { needs: ["item"], counted: true },
  deliver: { needs: ["item", "npc"], counted: true },
  befriend: { needs: ["critter"], counted: false },
  find: { needs: ["target"], counted: false },
  puzzle: { needs: ["room"], counted: false },
  defeat: { needs: ["enemy"], counted: true },
  clear: { needs: ["room"], counted: false },
} as const;

/**
 * One thing a quest asks the player to do. Which ids are used depends on the
 * type; the others are empty.
 */
export interface Step {
  readonly type: StepType;
  /** The area of a goto step or the hidden thing of a find step. */
  readonly target: string;
  /** The item of a collect or deliver step. */
  readonly item: string;
  /**
   * How many a collect, deliver or defeat step needs, at least 1; 0 on every
   * other step.
   */
  readonly count: number;
  /** The NPC of a talk step, or who receives a deliver step's item. */
  readonly npc: string;
  /** The grumpy kind of a defeat step. */
  readonly enemy: string;
  /** The species of a befriend step. */
  readonly critter: string;
  /** The room of a puzzle or clear step. */
  readonly room: string;
  /**
   * The species that must be the player's companion for a talk step to count;
   * empty for any companion or none. Always empty on other steps.
   */
  readonly companion: string;
  /**
   * The time of day a talk step only counts in; undefined for any time. Always
   * undefined on other steps.
   */
  readonly time: TimeOfDay | undefined;
  /** The HUD icon shown for the step. */
  readonly icon: string;
  /**
   * Whether the items the player already holds when the quest is accepted
   * count. Only true on a collect step that is the quest's first step.
   */
  readonly countHeld: boolean;
}

/** What finishing a quest gives; an empty id gives nothing. */
export interface Reward {
  readonly sticker: string;
  readonly item: string;
}

/** One quest, as described in a quests/<id>.json file. */
export interface Quest {
  readonly id: string;
  /** The id of the NPC who hands out the quest. */
  readonly giver: string;
  /** Whether it is a main quest; otherwise it is a side quest. */
  readonly main: boolean;
  readonly title: Translated;
  /** At least one. */
  readonly steps: readonly Step[];
  readonly reward: Reward;
}

/**
 * Reads one quest from a parsed quests/<id>.json. An omitted count on a
 * collect, deliver or defeat step becomes 1. Throws, naming the quest and the
 * step, on a missing id, no steps, an unknown step type, a step without an id
 * its type needs, a negative count or one on a step that is not counted, a
 * companion or time on a step that is not a talk step, a time other than day
 * or night, count_held on any step but a first collect step and a field of the
 * wrong JSON type.
 */
export function parseQuest(json: unknown): Quest {
  const id = new Fields(json, "quest").text("id");
  if (!id) {
    throw new Error("quest: missing id");
  }
  const owner = `quest "${id}"`;
  const fields = new Fields(json, owner);
  const steps = fields.objects("steps");
  if (steps.length === 0) {
    throw new Error(`${owner}: no steps`);
  }
  const reward = fields.object("reward");
  return {
    id,
    giver: fields.text("giver"),
    main: fields.flag("main"),
    title: fields.translated("title"),
    steps: steps.map((step, index) =>
      parseStep(step, index, `${owner} step ${index}`),
    ),
    reward: { sticker: reward.text("sticker"), item: reward.text("item") },
  };
}

function parseStep(fields: Fields, index: number, owner: string): Step {
  const type = fields.text("type");
  const time = fields.text("time");
  const values = {
    target: fields.text("target"),
    item: fields.text("item"),
    count: fields.wholeNumber("count"),
    npc: fields.text("npc"),
    enemy: fields.text("enemy"),
    critter: fields.text("critter"),
    room: fields.text("room"),
    companion: fields.text("companion"),
    icon: fields.text("icon"),
    countHeld: fields.flag("count_held"),
  };

  if (!isStepType(type)) {
    throw new Error(`${owner}: unknown type "${type}"`);
  }
  const { needs, counted } = STEP_TYPES[type];
  const missing = needs.find((name) => !values[name]);
  if (missing) {
    throw new Error(`${owner}: ${type} step missing ${missing}`);
  }
  if (type !== "talk" && values.companion) {
    throw new Error(`${owner}: ${type} step does not take a companion`);
  }
  if (type !== "talk" && time) {
    throw new Error(`${owner}: ${type} step does not take a time`);
  }
  if (time !== "" && !isTimeOfDay(time)) {
    throw new Error(
      `${owner}: ${type} step has unknown time "${time}", want "day" or "night"`,
    );
  }
  if (values.count < 0) {
    throw new Error(`${owner}: negative count ${values.count}`);
  }
  if (!counted && values.count !== 0) {
    throw new Error(`${owner}: ${type} step does not take a count`);
  }
  if (values.countHeld && (type !== "collect" || index > 0)) {
    throw new Error(
      `${owner}: count_held is only for a quest's first step, and only a collect step`,
    );
  }
  return {
    ...values,
    type,
    time: time === "" ? undefined : time,
    count: counted ? values.count || 1 : 0,
  };
}

function isStepType(text: string): text is StepType {
  return Object.hasOwn(STEP_TYPES, text);
}
