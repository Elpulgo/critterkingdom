import { Fields } from "../content/fields";

/**
 * The reserved goto target that ends the conversation. A file may not define a
 * node with this id.
 */
const END_NODE = "end";

/** How many choices a node may offer: two big buttons. */
const MAX_CHOICES = 2;

/**
 * One element of a node's `if` list, as it is in the file, such as
 * {"quest": "missing_hat", "is": "not_started"}. The caller decides what it
 * means.
 */
export type Condition = unknown;

/**
 * One element of a choice's `do` list, as it is in the file, such as
 * {"startQuest": "missing_hat"}. The caller decides what it means.
 */
export type Action = unknown;

/** One line a villager says. */
export interface Line {
  /** A string-table key, such as "grandma.hat.1". */
  readonly text: string;
  /** The portrait expression, such as "sad". */
  readonly face: string;
}

/** One answer button the player can pick. */
export interface Choice {
  /** A string-table key, such as "ui.yes". */
  readonly text: string;
  /** The picture on the button, such as "check". */
  readonly icon: string;
  /** The actions to run when the choice is picked, in order. */
  readonly do: readonly Action[];
  /** The node to go to next; "end" or "" ends the conversation. */
  readonly goto: string;
}

/** One step of a conversation. */
export interface DialogueNode {
  /**
   * The conditions that must all hold for the conversation to start at this
   * node.
   */
  readonly if: readonly Condition[];
  /**
   * Whether the file gave the node an `if` key. Only such nodes can start a
   * conversation; an empty list always holds.
   */
  readonly hasIf: boolean;
  /** Said one after another; at least one. */
  readonly lines: readonly Line[];
  /** Offered on the node's last line; at most two. */
  readonly choices: readonly Choice[];
}

/** One villager's dialogue file. */
export interface Dialogue {
  /** The villager's id, such as "grandma_hedgehog". */
  readonly npc: string;
  /**
   * The nodes by id, in file order. An id that is a whole number, such as "2",
   * comes before all others, because JSON.parse orders keys that way.
   */
  readonly nodes: ReadonlyMap<string, DialogueNode>;
}

/**
 * Reads one villager's dialogue from a parsed dialogue/<npc>.json. Throws,
 * naming the npc and the node, on an empty npc, no nodes, no node with an `if`
 * key, a node named "end", a node without lines, an empty line or choice text,
 * more than two choices, a goto that is not a node in the file, "end" or
 * nothing, and a field of the wrong JSON type.
 */
export function parseDialogue(json: unknown): Dialogue {
  const npc = new Fields(json, "dialogue").text("npc");
  const owner = `dialogue "${npc}"`;
  if (!npc) {
    throw new Error(`${owner}: empty npc`);
  }
  const fields = new Fields(json, owner).object("nodes");
  const nodes = new Map(
    fields.names().map((id) => [id, readNode(fields.object(id))]),
  );

  if (nodes.size === 0) {
    throw new Error(`${owner}: no nodes`);
  }
  if (nodes.has(END_NODE)) {
    throw new Error(
      `${owner}: node "${END_NODE}": the id is reserved for ending a conversation`,
    );
  }
  for (const [id, node] of nodes) {
    checkNode(node, nodes, `${owner}: node "${id}"`);
  }
  if (![...nodes.values()].some((node) => node.hasIf)) {
    throw new Error(`${owner}: no node with an if key to start at`);
  }
  return { npc, nodes };
}

function readNode(fields: Fields): DialogueNode {
  return {
    if: fields.list("if"),
    hasIf: fields.has("if"),
    lines: fields.objects("lines").map((line) => ({
      text: line.text("text"),
      face: line.text("face"),
    })),
    choices: fields.objects("choices").map((choice) => ({
      text: choice.text("text"),
      icon: choice.text("icon"),
      do: choice.list("do"),
      goto: choice.text("goto"),
    })),
  };
}

function checkNode(
  { lines, choices }: DialogueNode,
  nodes: ReadonlyMap<string, DialogueNode>,
  owner: string,
): void {
  if (lines.length === 0) {
    throw new Error(`${owner}: no lines`);
  }
  lines.forEach(({ text }, index) => {
    if (!text) {
      throw new Error(`${owner}: line ${index}: empty text`);
    }
  });
  if (choices.length > MAX_CHOICES) {
    throw new Error(
      `${owner}: ${choices.length} choices, at most ${MAX_CHOICES}: too many choices`,
    );
  }
  choices.forEach(({ text, goto }, index) => {
    if (!text) {
      throw new Error(`${owner}: choice ${index}: empty text`);
    }
    if (goto && goto !== END_NODE && !nodes.has(goto)) {
      throw new Error(
        `${owner}: choice ${index}: goto "${goto}": unknown node`,
      );
    }
  });
}
