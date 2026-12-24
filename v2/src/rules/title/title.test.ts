import { describe, expect, it } from "vitest";
import type { Critter } from "../save/save";
import { readSettings, writeSettings } from "../save/settings";
import { slotKey } from "../save/slots";
import { MemoryStore, writeSave } from "../save/store";
import type { Store } from "../save/store";
import { Title } from "./title";

const pip: Critter = { name: "Pip", species: "fox", colour: "orange" };
const nova: Critter = { name: "Nova", species: "hedgehog", colour: "grey" };

function fill(store: Store, slot: number, critter: Critter): void {
  writeSave(store, slotKey(slot), { critter, preset: "" });
}

/** A store with Pip in slot 1, Nova in slot 3 and nothing in slot 2. */
function storeWithPipAndNova(): MemoryStore {
  const store = new MemoryStore();
  fill(store, 1, pip);
  fill(store, 3, nova);
  return store;
}

/** The title on the species screen, for a new critter in slot 1. */
function onSpecies(store: Store = new MemoryStore()): Title {
  const title = new Title(store);
  title.pickSlot(1);
  return title;
}

describe("Continue", () => {
  it.each([
    {
      name: "the slot played last when it is filled",
      lastSlot: 3,
      want: { slot: 3, critter: nova },
    },
    {
      name: "the first filled slot when the one played last is empty",
      lastSlot: 2,
      want: { slot: 1, critter: pip },
    },
    {
      name: "the first filled slot when none has been played",
      lastSlot: 0,
      want: { slot: 1, critter: pip },
    },
  ])("starts $name, and remembers it", ({ lastSlot, want }) => {
    const store = storeWithPipAndNova();
    writeSettings(store, { lang: "en", lastSlot });
    const title = new Title(store);
    expect(title.screen).toBe("home");

    title.continue();

    expect(title.result).toEqual({ ...want, saveErrors: [] });
    expect(readSettings(store).settings).toMatchObject({
      lang: "en",
      lastSlot: want.slot,
    });
  });

  it("is not offered when no slot is filled", () => {
    const title = new Title(new MemoryStore());

    title.continue();

    expect(title.screen).toBe("slots");
    expect(title.continueSlot).toBeUndefined();
    expect(title.result).toBeUndefined();
  });
});

it("starting a game keeps the language that was chosen while the title was up", () => {
  const store = storeWithPipAndNova();
  writeSettings(store, { lang: "sv", lastSlot: 1 });
  const title = new Title(store);
  // As the settings screen of the title does.
  writeSettings(store, { lang: "en", lastSlot: 1 });

  title.pickSlot(3);

  expect(readSettings(store).settings).toMatchObject({
    lang: "en",
    lastSlot: 3,
  });
});

describe("a save slot", () => {
  it("that is filled starts its saved critter, and is remembered", () => {
    const store = storeWithPipAndNova();
    writeSettings(store, { lang: "", lastSlot: 1 });
    const title = new Title(store);

    title.pickSlot(3);

    expect(title.result).toEqual({ slot: 3, critter: nova, saveErrors: [] });
    expect(readSettings(store).settings.lastSlot).toBe(3);
  });

  it("that cannot be read is refused, and stays as it is", () => {
    const store = new MemoryStore();
    const corrupt = '{"version":3,"crit\0ter';
    store.save("slot2", corrupt);
    const title = new Title(store);

    title.pickSlot(2);

    expect(title.screen).toBe("slots");
    expect(title.result).toBeUndefined();
    expect(store.load("slot2")).toBe(corrupt);
  });
});

describe("a new critter", () => {
  it("is saved in its slot and leaves the other slots untouched", () => {
    const store = new MemoryStore();
    fill(store, 1, pip);
    writeSettings(store, { lang: "en", lastSlot: 1 });
    const slot1 = store.load("slot1");
    const title = new Title(store);

    title.pickSlot(2);
    title.pickSpecies("bunny");
    title.next();
    title.pickColour("pink");
    title.next();
    title.pickName("Tuva");

    const tuva = { name: "Tuva", species: "bunny", colour: "pink" };
    expect(title.result).toEqual({ slot: 2, critter: tuva, saveErrors: [] });
    expect(new Title(store).continueSlot).toEqual({
      number: 2,
      state: "filled",
      critter: tuva,
    });
    expect(readSettings(store).settings).toMatchObject({
      lang: "en",
      lastSlot: 2,
    });
    expect(store.load("slot1")).toBe(slot1);
  });

  it("is the fox in its first coat when nothing but next is pressed", () => {
    const title = onSpecies();

    title.next();
    title.next();
    title.pickName("Pip");

    expect(title.result?.critter).toEqual(pip);
  });

  it("is selected without leaving the step, which only next does", () => {
    const title = onSpecies();

    title.pickSpecies("bunny");
    expect(title).toMatchObject({ screen: "species", species: "bunny" });
    title.next();
    expect(title.screen).toBe("colour");

    title.pickColour("yellow");
    expect(title).toMatchObject({ screen: "colour", coat: "yellow" });
    title.next();
    expect(title.screen).toBe("name");
  });

  it.each([
    { name: "keeps a shared coat", picked: "grey", want: "grey" },
    {
      name: "swaps a species' own coat for the new species' first",
      picked: "cream",
      want: "brown",
    },
  ])("$name when another species is chosen", ({ picked, want }) => {
    const title = onSpecies();
    title.pickSpecies("bunny");
    title.next();
    title.pickColour(picked);
    title.back();

    title.pickSpecies("hedgehog");

    expect(title.coat).toBe(want);
  });

  it("cannot be of a species or in a coat that is not offered", () => {
    const title = onSpecies();

    title.pickSpecies("dragon");
    title.next();
    title.pickColour("cream");

    expect(title).toMatchObject({ species: "fox", coat: "orange" });
  });

  it("keeps its species when going back from the colour", () => {
    const title = onSpecies();
    title.pickSpecies("hedgehog");
    title.next();

    title.back();

    expect(title).toMatchObject({ screen: "species", species: "hedgehog" });
  });

  it("is not saved when the player leaves before the name", () => {
    const store = new MemoryStore();
    const title = onSpecies(store);
    title.next();
    title.next();

    title.back();
    title.back();
    title.back();

    expect(title.screen).toBe("slots");
    expect(title.result).toBeUndefined();
    for (const key of ["slot1", "slot2", "slot3", "settings"]) {
      expect(() => store.load(key)).toThrow(
        expect.objectContaining({ code: "not-found" }),
      );
    }
  });

  it("is played even when the store fails to save it, with the error", () => {
    const full = new Error("storage is full");
    // Stands in for browser storage that is full or blocked.
    class FullStore extends MemoryStore {
      override save(): void {
        throw full;
      }
    }
    const title = onSpecies(new FullStore());
    title.next();
    title.pickColour("yellow");
    title.next();

    title.typeName("  Sixten  ");

    expect(title.result).toEqual({
      slot: 1,
      critter: { name: "Sixten", species: "fox", colour: "yellow" },
      saveErrors: [full, full],
    });
  });

  it("stays as it was named, whatever is pressed after that", () => {
    const store = new MemoryStore();
    const title = onSpecies(store);
    title.next();
    title.next();
    title.pickName("Pip");
    const slot1 = store.load("slot1");

    title.typeName("Nova");
    title.back();

    expect(title.screen).toBe("name");
    expect(title.result?.critter).toEqual(pip);
    expect(store.load("slot1")).toBe(slot1);
  });
});
