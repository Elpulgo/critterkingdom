// @vitest-environment happy-dom
import { expect, it } from "vitest";
import type { StickerChoice } from "../rules/ui/stickerPicker";
import { createStickerPickerView } from "./stickerPickerView";

const choices: StickerChoice[] = [
  { id: "frog", name: "Groda", unlocked: true },
  { id: "bird", name: "?", unlocked: false },
  { id: "snail", name: "Snigel", unlocked: true },
];

const strings: Record<string, string> = {
  "ui.wall.title": "Välj ett klistermärke",
  "ui.wall.takedown": "Ta ner",
  "ui.wall.close": "Stäng",
};

/** The picker on the page, for a slot that holds current, and what it reports. */
function openPicker(current?: string) {
  const picked: string[] = [];
  const closed: string[] = [];
  const view = createStickerPickerView({
    url: (path) => path,
    t: (key) => strings[key],
    onPick: (id) => picked.push(id),
    onClose: () => closed.push("closed"),
  });
  document.body.replaceChildren(view.element);
  view.show(choices, current);

  const buttons = () => [...view.element.querySelectorAll("button")];
  const nameOf = (button: HTMLButtonElement) =>
    button.getAttribute("aria-label") ?? button.textContent;
  const find = (name: string) =>
    buttons().find((button) => nameOf(button) === name);
  function tap(name: string) {
    const button = find(name);
    if (!button) {
      throw new Error(`The picker has no button "${name}"`);
    }
    button.click();
  }
  /** The names of the stickers that show as hanging on the slot. */
  const marked = () =>
    buttons()
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map(nameOf);
  return { view, picked, closed, find, tap, marked };
}

it.each([
  { sticker: "the unlocked frog", name: "Groda", want: ["frog"] },
  { sticker: "the unlocked snail", name: "Snigel", want: ["snail"] },
  { sticker: "the locked bird", name: "?", want: [] },
])("a tap on $sticker chooses $want", ({ name, want }) => {
  const { picked, closed, tap } = openPicker();

  tap(name);

  expect(picked).toEqual(want);
  expect(closed).toEqual([]);
});

it("taking down is offered only for a slot that holds a sticker, which is marked", () => {
  const empty = openPicker();
  expect(empty.find("Ta ner")).toBeUndefined();
  expect(empty.marked()).toEqual([]);

  const { picked, tap, marked } = openPicker("frog");
  expect(marked()).toEqual(["Groda"]);
  tap("Ta ner");
  expect(picked).toEqual([""]);
});

it("closing the picker with the close button, outside the panel or with Esc chooses nothing", () => {
  const { view, picked, closed, tap } = openPicker("frog");

  view.element.querySelector<HTMLElement>(".panel")?.click();
  expect(closed).toHaveLength(0);

  tap("Stäng");
  expect(closed).toHaveLength(1);

  view.element.click();
  expect(closed).toHaveLength(2);

  view.element.dispatchEvent(
    new KeyboardEvent("keydown", { code: "Escape", bubbles: true }),
  );
  expect(closed).toHaveLength(3);
  expect(picked).toEqual([]);
});
