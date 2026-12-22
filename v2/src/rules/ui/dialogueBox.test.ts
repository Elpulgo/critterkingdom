import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseDialogue } from "../dialogue/dialogue";
import { startDialogue } from "../dialogue/runner";
import { parseQuest } from "../quest/definition";
import { talkRules } from "../session/talkRules";
import type { InitialTalkState } from "../session/talkState";
import { createTalkState } from "../session/talkState";
import type { DialogueInput } from "./dialogueBox";
import { DialogueBox } from "./dialogueBox";

/** Reads one of the game's own data files, such as "quests/berry_pie". */
function shipped(name: string): unknown {
  const file = new URL(`../../../../assets/data/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"));
}

const quests = [
  "sleepy_tree",
  "berry_pie",
  "slimes_in_the_berry_patch",
  "missing_hat",
  "fix_bridge",
].map((id) => parseQuest(shipped(`quests/${id}`)));

/**
 * Opens the box on the villager's shipped conversation. Every string-table key
 * is shown as itself, so a test can tell which line is up.
 */
function open(npc: string, initial?: InitialTalkState) {
  const state = createTalkState(quests, initial);
  const rules = talkRules(state, () => "day");
  const runner = startDialogue(
    parseDialogue(shipped(`dialogue/${npc}`)),
    rules,
    rules,
  );
  return { box: new DialogueBox(runner, npc, (key) => key), state };
}

const nothing: DialogueInput = { paw: false, tap: false, moveX: 0 };
const paw: DialogueInput = { ...nothing, paw: true };
const tapBeside: DialogueInput = { ...nothing, tap: true };
const left: DialogueInput = { ...nothing, moveX: -1 };
const right: DialogueInput = { ...nothing, moveX: 1 };

/** Runs one tick with the input in. */
function step(box: DialogueBox, input: DialogueInput): void {
  box.update(1 / 60, input);
}

const choiceTexts = (box: DialogueBox) => box.choices().map(({ text }) => text);

describe("DialogueBox", () => {
  it.each([
    { name: "paw", press: paw },
    { name: "a tap", press: tapBeside },
  ])(
    "shows a typing line at once on $name, and moves on with the next",
    ({ press }) => {
      const { box } = open("mayor_owl", {
        quests: { sleepy_tree: { status: "done" } },
      });
      expect(box.nameKey()).toBe("npc.mayor_owl.name");
      step(box, nothing);
      expect(box.text()).not.toBe("mayor.tree.done.1");

      step(box, press);
      expect(box.text()).toBe("mayor.tree.done.1");

      step(box, press);
      expect(box.text()).not.toBe("mayor.tree.done.2");
      step(box, press);
      expect(box.text()).toBe("mayor.tree.done.2");
      expect(box.done()).toBe(false);

      step(box, press);
      expect(box.done()).toBe(true);
    },
  );

  it("types a question out by itself, and only then shows its buttons", () => {
    const { box } = open("mayor_owl");
    step(box, paw); // shows mayor.tree.offer.1
    step(box, paw); // moves on to mayor.tree.offer.2, the question

    box.update(0.25, nothing);
    expect(box.text()).toBe("mayor.tree");
    expect(box.choices()).toEqual([]);

    box.update(0.25, nothing);
    expect(box.text()).toBe("mayor.tree.offer.2");
    expect(choiceTexts(box)).toEqual(["ui.yes", "ui.later"]);
  });

  /**
   * Presses the baker's chatter up to its yes/no question, with its buttons
   * showing. With two side quests active the baker has no quest to offer.
   */
  function question(): DialogueBox {
    const { box } = open("baker_badger", {
      quests: {
        missing_hat: { status: "active" },
        fix_bridge: { status: "active" },
      },
    });
    step(box, paw); // shows baker.chat.1
    expect(box.face()).toBe("happy");
    step(box, paw); // moves on to baker.chat.2, the question
    expect(box.face()).toBe("neutral");
    expect(box.choices()).toEqual([]);
    step(box, paw); // shows the question and its buttons
    expect(box.text()).toBe("baker.chat.2");
    expect(choiceTexts(box)).toEqual(["ui.yes", "ui.no"]);
    return box;
  }

  it("keeps a question up until a button is picked", () => {
    const box = question();

    step(box, paw);
    step(box, tapBeside);

    expect(box.text()).toBe("baker.chat.2");
    expect(choiceTexts(box)).toEqual(["ui.yes", "ui.no"]);
    expect(box.highlighted()).toBeUndefined();
  });

  it.each<{ name: string; inputs: DialogueInput[]; reply: string }>([
    {
      name: "a tap on the second button takes the second choice's goto",
      inputs: [{ ...nothing, pick: 1 }],
      reply: "baker.no.1",
    },
    {
      name: "paw after moving right takes the second choice's goto",
      inputs: [right, paw],
      reply: "baker.no.1",
    },
    {
      name: "paw after moving left takes the first choice's goto",
      inputs: [left, paw],
      reply: "baker.yes.1",
    },
  ])("$name", ({ inputs, reply }) => {
    const box = question();

    for (const input of inputs) {
      step(box, input);
    }
    step(box, paw); // shows the reply

    expect(box.text()).toBe(reply);
    expect(box.choices()).toEqual([]);
    expect(box.highlighted()).toBeUndefined();
  });

  it("highlights the button that a direction points at, until another one does", () => {
    const box = question();

    step(box, right);
    step(box, nothing);
    expect(box.highlighted()).toBe(1);

    step(box, left);
    expect(box.highlighted()).toBe(0);
  });

  it("leaves a highlighted choice to paw: a tap beside the buttons does not pick it", () => {
    const { box, state } = open("mayor_owl");
    for (let i = 0; i < 3; i++) {
      step(box, paw); // to the end of mayor.tree.offer.2, the question
    }
    step(box, left);

    step(box, tapBeside);
    expect(box.text()).toBe("mayor.tree.offer.2");
    expect(box.highlighted()).toBe(0);
    expect(state.questStatus("sleepy_tree")).toBe("not_started");

    step(box, paw);
    expect(state.questStatus("sleepy_tree")).toBe("active");
  });

  it("passes on a failing action and stays on the question", () => {
    const { box, state } = open("baker_badger");
    for (let i = 0; i < 3; i++) {
      step(box, paw); // to the end of baker.pie.offer.2, the question
    }
    // No room is left for the pie quest that yes starts.
    state.startQuest("missing_hat");
    state.startQuest("fix_bridge");

    expect(() => step(box, { ...nothing, pick: 0 })).toThrow(
      "too many active side quests",
    );

    expect(box.done()).toBe(false);
    expect(box.text()).toBe("baker.pie.offer.2");
    expect(choiceTexts(box)).toEqual(["ui.yes", "ui.later"]);
  });
});
