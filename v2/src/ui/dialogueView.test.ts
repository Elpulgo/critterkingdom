// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createAssetLoader } from "../assets/loader";
import { parseDialogue } from "../rules/dialogue/dialogue";
import { startDialogue } from "../rules/dialogue/runner";
import { Catalog, parseTable } from "../rules/i18n/i18n";
import { DialogueBox } from "../rules/ui/dialogueBox";
import { createDialogueView } from "./dialogueView";

const catalog = new Catalog(
  new Map([
    [
      "sv",
      parseTable({
        "npc.mayor_owl.name": "Borgmästare Uggla",
        "mayor.hello": "Hoo!",
        "mayor.sad": "Hoo...",
        "mayor.question": "Vill du leta?",
        "ui.yes": "Ja!",
        "ui.later": "Sen",
      }),
    ],
  ]),
  "sv",
);
const t = (key: string) => catalog.t(key);

const { url } = createAssetLoader({
  manifest: Object.fromEntries(
    [
      "sprites/portraits/mayor_owl_happy.png",
      "sprites/portraits/mayor_owl_neutral.png",
      "sprites/ui/checkmark.png",
    ].map((path) => [path, { url: path, bytes: 1 }]),
  ),
  baseUrl: "/assets/",
  // Stand in for the network and the browser's decoding: only url is used.
  fetch: () => Promise.reject(new Error("nothing is loaded here")),
  decodeImage: () => Promise.resolve(undefined),
  decodeAudio: () => Promise.resolve(undefined),
  strict: true,
  fallbacks: { image: undefined, audio: undefined },
});

/** A conversation that says hello, is sad for a line, and asks a question. */
function openBox(): DialogueBox {
  const dialogue = parseDialogue({
    npc: "mayor_owl",
    nodes: {
      start: {
        if: [],
        lines: [
          { text: "mayor.hello", face: "happy" },
          { text: "mayor.sad", face: "sad" },
          { text: "mayor.question", face: "neutral" },
        ],
        choices: [
          { text: "ui.yes", icon: "check", goto: "end" },
          { text: "ui.later", icon: "cross", goto: "end" },
        ],
      },
    },
  });
  // The conversation has no conditions and no actions to answer.
  const rules = { holds: () => true, do: () => {} };
  return new DialogueBox(startDialogue(dialogue, rules, rules), "mayor_owl", t);
}

/** Shows the whole of the line that is typing, or moves on to the next one. */
function press(box: DialogueBox) {
  box.update(0, { paw: true, tap: false, moveX: 0 });
}

/** The box and its view, with what the player's taps did, in order. */
function createTestView() {
  const box = openBox();
  const taps: string[] = [];
  const view = createDialogueView({
    url,
    t,
    onPress: () => taps.push("press"),
    onPick: (index) => taps.push(`pick ${index}`),
  });

  function find(selector: string): HTMLElement {
    const part = view.element.querySelector<HTMLElement>(selector);
    if (!part) {
      throw new Error(`The dialogue box has no ${selector}`);
    }
    return part;
  }
  const buttons = () => [...view.element.querySelectorAll("button")];

  /** Goes on to the question, with its buttons showing. */
  function ask() {
    for (let presses = 0; presses < 5; presses++) {
      press(box);
    }
    view.show(box);
  }

  return { box, view, taps, find, buttons, ask };
}

function pointerDown(part: HTMLElement) {
  part.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
}

/** The click that a browser sends when the finger or mouse button goes up. */
function clickByPointer(part: HTMLElement) {
  part.dispatchEvent(new PointerEvent("click", { bubbles: true, detail: 1 }));
}

it("a tap anywhere on the box presses, but a tap on a choice button only picks that choice", () => {
  const { box, view, taps, find, buttons, ask } = createTestView();
  ask();
  expect(buttons().map((button) => button.textContent)).toEqual(["Ja!", "Sen"]);

  pointerDown(view.element);
  pointerDown(find(".dialogue-text"));
  expect(taps).toEqual(["press", "press"]);

  const later = buttons()[1];
  pointerDown(later);
  // The game draws the box again on every tick while the finger is down.
  view.show(box);
  expect(buttons()[1]).toBe(later);
  clickByPointer(later);
  expect(taps).toEqual(["press", "press", "pick 1"]);
});

it("a tap that began before the buttons showed picks none of them when it ends on one", () => {
  const { taps, find, buttons, ask } = createTestView();

  pointerDown(find(".dialogue-text"));
  ask();
  clickByPointer(buttons()[0]);

  expect(taps).toEqual(["press"]);
});

it("a click without a pointer, as a keyboard or a screen reader sends, picks its choice", () => {
  const { view, taps, buttons, ask } = createTestView();
  pointerDown(view.element); // the last tap, which showed the buttons
  ask();

  buttons()[0].click();

  expect(taps).toEqual(["press", "pick 0"]);
});

it("a face without a portrait shows the neutral one", () => {
  const { box, view, find } = createTestView();
  const portrait = () => find("img").getAttribute("src");
  view.show(box);
  expect(portrait()).toBe("/assets/sprites/portraits/mayor_owl_happy.png");

  press(box); // shows the whole hello
  press(box); // moves on to the sad line
  view.show(box);

  expect(box.face()).toBe("sad");
  expect(portrait()).toBe("/assets/sprites/portraits/mayor_owl_neutral.png");
});
