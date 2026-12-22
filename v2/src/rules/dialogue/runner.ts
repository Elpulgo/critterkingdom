import type {
  Action,
  Choice,
  Condition,
  Dialogue,
  DialogueNode,
  Line,
} from "./dialogue";

/**
 * Decides whether a node's `if` conditions hold. The runner never looks inside
 * a condition: it hands each one over as it is in the file.
 */
export interface Conditions {
  /** Throws on a condition it cannot make sense of. */
  holds(condition: Condition): boolean;
}

/** Runs a choice's `do` actions, handed over as they are in the file. */
export interface Actions {
  /** Throws on an action it cannot make sense of or cannot do. */
  do(action: Action): void;
}

/**
 * Why a conversation could not start or go on:
 * - no_entry: no node that can start a conversation has all its conditions
 *   holding, so the villager has nothing to say.
 * - choice_required: the player has to pick one of the choices.
 * - no_such_choice: the step has no choices, or none with that index.
 * - done: the conversation has ended.
 */
export type DialogueErrorReason =
  "no_entry" | "choice_required" | "no_such_choice" | "done";

/** A step that the conversation refuses, as opposed to a broken file. */
export class DialogueError extends Error {
  override readonly name = "DialogueError";
  readonly reason: DialogueErrorReason;

  constructor(reason: DialogueErrorReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * Begins a conversation at the first node, in file order, that has an `if` key
 * and whose conditions all hold; an empty list always holds. A node without an
 * `if` key is only reached by a choice's goto. Throws a DialogueError with
 * reason no_entry when no such node holds, and an error that names the node and
 * the condition when checking one fails.
 */
export function startDialogue(
  dialogue: Dialogue,
  conditions: Conditions,
  actions: Actions,
): Runner {
  const owner = `dialogue "${dialogue.npc}"`;
  for (const [id, node] of dialogue.nodes) {
    const holds = (condition: Condition, index: number) =>
      inContext(`${owner}: node "${id}": condition ${index}`, () =>
        conditions.holds(condition),
      );
    if (node.hasIf && node.if.every(holds)) {
      return new Runner(dialogue, actions, id, node);
    }
  }
  throw new DialogueError("no_entry", `${owner}: no entry node holds`);
}

/** Steps through one conversation; startDialogue makes it. */
export class Runner {
  private readonly dialogue: Dialogue;
  private readonly actions: Actions;
  private nodeId: string;
  private node: DialogueNode;
  private lineIndex = 0;
  private ended = false;

  constructor(
    dialogue: Dialogue,
    actions: Actions,
    nodeId: string,
    node: DialogueNode,
  ) {
    this.dialogue = dialogue;
    this.actions = actions;
    this.nodeId = nodeId;
    this.node = node;
  }

  /** What the villager says now; undefined once the conversation has ended. */
  line(): Line | undefined {
    return this.ended ? undefined : this.node.lines[this.lineIndex];
  }

  /**
   * The answers offered on this step. It is empty except on the last line of a
   * node that has choices, so the question and its buttons come together.
   */
  choices(): readonly Choice[] {
    return !this.ended && this.onLastLine() ? this.node.choices : [];
  }

  /** Whether the conversation has ended. */
  done(): boolean {
    return this.ended;
  }

  /**
   * Moves on to the node's next line, or ends the conversation after the last
   * line of a node without choices. Throws a DialogueError, and does not move,
   * with reason choice_required on a step that offers choices and done after
   * the end.
   */
  advance(): void {
    this.checkNotEnded();
    if (this.choices().length > 0) {
      throw new DialogueError(
        "choice_required",
        `${this.where()}: a choice is required`,
      );
    }
    if (this.onLastLine()) {
      this.ended = true;
    } else {
      this.lineIndex++;
    }
  }

  /**
   * Picks the choice at index: runs its actions in order, then moves to the
   * first line of its goto node, whose `if` is not checked, or ends the
   * conversation for "end" or an empty goto. Throws a DialogueError, and does
   * not move, with reason no_such_choice for an index that choices() does not
   * have and done after the end. When an action throws, the error names the
   * action, and the conversation stays on the same step; actions that already
   * ran are not undone.
   */
  choose(index: number): void {
    this.checkNotEnded();
    const choice = this.choices()[index];
    if (!choice) {
      throw new DialogueError(
        "no_such_choice",
        `${this.where()}: choice ${index}: no such choice`,
      );
    }
    choice.do.forEach((action, i) => {
      inContext(`${this.where()}: choice ${index}: action ${i}`, () =>
        this.actions.do(action),
      );
    });

    // parseDialogue lets a goto name a node of the file, "end" or nothing, and
    // no node is named "end".
    const next = choice.goto ? this.dialogue.nodes.get(choice.goto) : undefined;
    if (!next) {
      this.ended = true;
      return;
    }
    this.nodeId = choice.goto;
    this.node = next;
    this.lineIndex = 0;
  }

  private onLastLine(): boolean {
    return this.lineIndex === this.node.lines.length - 1;
  }

  private checkNotEnded(): void {
    if (this.ended) {
      throw new DialogueError("done", `${this.where()}: conversation is over`);
    }
  }

  /** Where the conversation is, to start an error message with. */
  private where(): string {
    return `dialogue "${this.dialogue.npc}": node "${this.nodeId}"`;
  }
}

/** Runs act, and puts where before the message of an error it throws. */
function inContext<T>(where: string, act: () => T): T {
  try {
    return act();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${where}: ${reason}`, { cause: error });
  }
}
