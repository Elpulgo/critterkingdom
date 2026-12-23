// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Catalog, parseTable } from "../rules/i18n/i18n";
import { slotKey } from "../rules/save/slots";
import { MemoryStore, writeSave } from "../rules/save/store";
import { Title } from "../rules/title/title";
import { createTitleView } from "./titleView";

const swedish = parseTable(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, "../../../assets/data/strings/sv.json"),
      "utf8",
    ),
  ),
);

/** The title of this store on the page, in Swedish, played by its buttons. */
function openTitle(store: MemoryStore) {
  const title = new Title(store);
  const catalog = new Catalog(new Map([["sv", swedish]]), "sv");
  const pickedSlots: number[] = [];

  /** Does this in the title for a tap, and shows the title again. */
  function onTap<Args extends unknown[]>(action: (...args: Args) => void) {
    return (...args: Args) => {
      action(...args);
      view.show(title);
    };
  }
  const view = createTitleView({
    url: (path) => path,
    t: (key) => catalog.t(key),
    onContinue: onTap(() => title.continue()),
    onSlot: onTap((number) => {
      pickedSlots.push(number);
      title.pickSlot(number);
    }),
    onSpecies: onTap((id) => title.pickSpecies(id)),
    onColour: onTap((coatId) => title.pickColour(coatId)),
    onNext: onTap(() => title.next()),
    onName: onTap((name) => title.pickName(name)),
    onTypedName: onTap((text) => title.typeName(text)),
    onBack: onTap(() => title.back()),
    onSettings: () => {},
  });
  document.body.replaceChildren(view.element);
  view.show(title);

  const buttons = () => [...view.element.querySelectorAll("button")];
  /** The slots from the first; Continue is another button. */
  const slots = () => [
    ...view.element.querySelectorAll<HTMLButtonElement>(".title-slot"),
  ];
  function tap(name: string) {
    const button = buttons().find((button) => nameOf(button) === name);
    if (!button) {
      throw new Error(`The title has no button "${name}"`);
    }
    button.click();
  }
  /** The names of the buttons that are marked as selected. */
  const marked = () =>
    buttons()
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map(nameOf);
  return { title, pickedSlots, slots, tap, marked };
}

/** What a screen reader calls a button. */
function nameOf(button: HTMLButtonElement): string | null {
  return button.getAttribute("aria-label") ?? button.textContent;
}

it("makes the critter that is tapped together, in the empty slot that was tapped", () => {
  const { title, slots, tap } = openTitle(new MemoryStore());

  slots()[1].click();
  tap("Kanin");
  tap("Vidare");
  tap("Grå");
  tap("Vidare");
  tap("Tuva");

  expect(title.result).toEqual({
    slot: 2,
    critter: { name: "Tuva", species: "bunny", colour: "grey" },
    saveErrors: [],
  });
});

it("a tap on a species marks only that one, and next leaves the step", () => {
  const { slots, tap, marked } = openTitle(new MemoryStore());
  slots()[0].click();
  expect(marked()).toEqual(["Räv"]);

  tap("Igelkott");
  expect(marked()).toEqual(["Igelkott"]);

  tap("Vidare");
  // The colours, with the hedgehog's own coat selected.
  expect(marked()).toEqual(["Brun"]);
});

it("a slot that cannot be read cannot be pressed", () => {
  const store = new MemoryStore();
  store.save(slotKey(1), "not a save");
  const { pickedSlots, slots } = openTitle(store);

  slots()[0].click();
  expect(pickedSlots).toEqual([]);

  slots()[1].click();
  expect(pickedSlots).toEqual([2]);
});

it("a saved critter without a name is offered as Pip, not as an empty button", () => {
  const store = new MemoryStore();
  // As a game saves it that was started past the title.
  const critter = { name: "", species: "", colour: "" };
  writeSave(store, slotKey(1), { critter, preset: "" });

  const { slots } = openTitle(store);

  expect(nameOf(slots()[0])).toBe("Pip");
});

it("a tap that began while the game was loading picks no slot when it ends on one", () => {
  const { pickedSlots, slots } = openTitle(new MemoryStore());
  const click = () =>
    slots()[0].dispatchEvent(
      new PointerEvent("click", { bubbles: true, detail: 1 }),
    );

  click();
  expect(pickedSlots).toEqual([]);

  slots()[0].dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  click();
  expect(pickedSlots).toEqual([1]);
});
