import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseDialogue } from "./dialogue";

/** The dialogue file of docs/PLAN.md, Appendix A, which v1's tests read too. */
const appendixA = fileURLToPath(
  new URL(
    "../../../../internal/dialogue/testdata/grandma_hedgehog.json",
    import.meta.url,
  ),
);

/** A node a conversation can start at, with nothing wrong in it. */
const greeting = { if: [], lines: [{ text: "fox.1" }] };

/** The fox's dialogue file with the given nodes. */
function fox(nodes: unknown) {
  return { npc: "fox", nodes };
}

describe("parseDialogue", () => {
  it("keeps the node order, lines and choices of the Appendix A dialogue", () => {
    const dialogue = parseDialogue(JSON.parse(readFileSync(appendixA, "utf8")));

    expect(dialogue.npc).toBe("grandma_hedgehog");
    expect([...dialogue.nodes]).toEqual([
      [
        "start",
        {
          if: [{ quest: "missing_hat", is: "not_started" }],
          hasIf: true,
          lines: [
            { text: "grandma.hat.1", face: "sad" },
            { text: "grandma.hat.2", face: "neutral" },
          ],
          choices: [
            {
              text: "ui.yes",
              icon: "check",
              do: [{ startQuest: "missing_hat" }],
              goto: "thanks",
            },
            { text: "ui.later", icon: "cross", do: [], goto: "end" },
          ],
        },
      ],
      [
        "thanks",
        {
          if: [],
          hasIf: false,
          lines: [{ text: "grandma.hat.thanks", face: "happy" }],
          choices: [],
        },
      ],
    ]);
  });

  it("can start at a node whose if list is empty", () => {
    const dialogue = parseDialogue(fox({ start: greeting }));

    expect(dialogue.nodes.get("start")?.hasIf).toBe(true);
  });

  it.each<{ name: string; goto: object; want: string }>([
    { name: "a node in the file", goto: { goto: "start" }, want: "start" },
    { name: "end", goto: { goto: "end" }, want: "end" },
    { name: "nothing", goto: {}, want: "" },
  ])("accepts a choice that goes to $name", ({ goto, want }) => {
    const choices = [{ text: "ui.yes", icon: "check", ...goto }];

    const dialogue = parseDialogue(fox({ start: { ...greeting, choices } }));

    expect(dialogue.nodes.get("start")?.choices[0]?.goto).toBe(want);
  });

  // Two rows of the Go table of invalid files are not here, because
  // parseDialogue takes what JSON.parse returned:
  // - "duplicate node id": JSON.parse keeps only the last of two equal keys, so
  //   the repeat is no longer visible. The Decisions table of the spec for this
  //   port drops the rule ("What happens to v1's "duplicate node id" rule for
  //   dialogue files?"); v1's TestParse_RejectsStructurallyInvalidFiles still
  //   checks it.
  // - "malformed json": malformed text never reaches parseDialogue.
  it.each<{ name: string; json: unknown; want: string }>([
    {
      name: "a choice that goes to a node not in the file",
      json: fox({
        start: {
          ...greeting,
          choices: [{ text: "ui.yes", icon: "check", goto: "nowhere" }],
        },
      }),
      want: 'dialogue "fox": node "start": choice 0: goto "nowhere": unknown node',
    },
    {
      name: "a node with three choices",
      json: fox({
        start: {
          ...greeting,
          choices: [
            { text: "ui.yes", icon: "check" },
            { text: "ui.later", icon: "cross" },
            { text: "ui.maybe", icon: "star" },
          ],
        },
      }),
      want: 'dialogue "fox": node "start": 3 choices, at most 2: too many choices',
    },
    {
      name: "an empty npc",
      json: { npc: "", nodes: { start: greeting } },
      want: 'dialogue "": empty npc',
    },
    {
      name: "a file without nodes",
      json: fox({}),
      want: 'dialogue "fox": no nodes',
    },
    {
      name: "a file where no node has an if key",
      json: fox({ start: { lines: [{ text: "fox.1" }] } }),
      want: 'dialogue "fox": no node with an if key to start at',
    },
    {
      name: "a node named end",
      json: fox({ start: greeting, end: { lines: [{ text: "fox.2" }] } }),
      want: 'dialogue "fox": node "end": the id is reserved for ending a conversation',
    },
    {
      name: "a node without lines",
      json: fox({ start: { if: [], lines: [] } }),
      want: 'dialogue "fox": node "start": no lines',
    },
    {
      name: "a line with an empty text",
      json: fox({ start: { if: [], lines: [{ text: "", face: "happy" }] } }),
      want: 'dialogue "fox": node "start": line 0: empty text',
    },
    {
      name: "a choice with an empty text",
      json: fox({
        start: { ...greeting, choices: [{ text: "", icon: "check" }] },
      }),
      want: 'dialogue "fox": node "start": choice 0: empty text',
    },
    {
      name: "an if that is not a list",
      json: fox({ start: { ...greeting, if: { quest: "missing_hat" } } }),
      want: 'dialogue "fox": field "nodes.start.if" is an object, want a list',
    },
  ])("rejects $name", ({ json, want }) => {
    expect(() => parseDialogue(json)).toThrow(new Error(want));
  });
});
