import { describe, expect, it } from "vitest";
import { createAutosaver } from "./autosave";
import { loadPlaythrough } from "./playthrough";
import type { SaveGame } from "./save";
import { MemoryStore, writeSave } from "./store";
import type { Store } from "./store";

const pip = { name: "Pip", species: "fox", colour: "red" };

/** On the meadow with the hat picked up and berries for the pie. */
const onTheMeadow = {
  map: "meadow",
  x: 19.5,
  y: 9.25,
  session: {
    quests: { quests: { missing_hat: { status: "active", step: 2 } } },
    inventory: { items: { berry: 2, grandmas_hat: 1 } },
    picked: [{ map: "meadow", objectId: 3 }],
  },
};

/** What a slot without a usable save starts with. */
const newGame = {
  critter: { name: "", species: "", colour: "" },
  preset: "",
};

describe("loading a playthrough", () => {
  it("starts a new game in an empty slot", () => {
    expect(loadPlaythrough(new MemoryStore(), "slot1")).toEqual({
      ...newGame,
      autosave: true,
    });
  });

  it.each<{ name: string; saved: Omit<SaveGame, "version"> }>([
    {
      name: "a game in progress where it was saved",
      saved: { critter: pip, preset: "little-explorer", progress: onTheMeadow },
    },
    {
      name: "a save with no playthrough yet, keeping its critter and preset",
      saved: { critter: pip, preset: "little-explorer" },
    },
    {
      name: "a game in which no preset was picked",
      saved: { critter: pip, preset: "", progress: onTheMeadow },
    },
  ])("resumes $name, also after the next autosave", ({ saved }) => {
    const store = new MemoryStore();
    writeSave(store, "slot1", saved);

    const first = loadPlaythrough(store, "slot1");
    expect(first).toEqual({ ...saved, autosave: true });

    const autosaver = createAutosaver(store, "slot1", () => first);
    autosaver.markDirty();
    autosaver.flush();
    expect(loadPlaythrough(store, "slot1")).toEqual(first);
  });

  it("resumes a version 1 save, from before presets, with none picked", () => {
    const store = new MemoryStore();
    store.save(
      "slot1",
      '{"version":1,"name":"Pip","species":"fox","colour":"red"}',
    );

    expect(loadPlaythrough(store, "slot1")).toEqual({
      critter: pip,
      preset: "",
      autosave: true,
    });
  });
});

describe("a save that cannot be used", () => {
  const corrupt = '{"version": 3, "critter": ';
  const newer = '{"version": 99, "critter": {"name": "Pip"}}';

  it("is copied unchanged before a new game may overwrite it when it is corrupt", () => {
    const store = new FaultyStore({ slot1: corrupt });

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: true,
      problem: expect.stringContaining("slot1-broken"),
    });
    expect(store.texts).toEqual({ slot1: corrupt, "slot1-broken": corrupt });
  });

  it("is never overwritten when it is corrupt and cannot be copied", () => {
    const store = new FaultyStore({ slot1: corrupt }, "save");

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: false,
      problem: expect.stringContaining("storage refused the save"),
    });
    expect(store.texts).toEqual({ slot1: corrupt });
  });

  it("is left alone when it is from a newer game", () => {
    const store = new FaultyStore({ slot1: newer });

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: false,
      problem: expect.stringContaining("version 99"),
    });
    expect(store.texts).toEqual({ slot1: newer });
  });

  it("is left alone when the store fails to load it", () => {
    const store = new FaultyStore({ slot1: corrupt }, "load");

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: false,
      problem: expect.stringContaining("storage refused the load"),
    });
    expect(store.texts).toEqual({ slot1: corrupt });
  });
});

/**
 * Stands in for browser storage: shows every text it holds, and can refuse
 * all loads or all saves.
 */
class FaultyStore implements Store {
  readonly texts: Record<string, string>;
  private readonly refused: "load" | "save" | undefined;

  constructor(texts: Record<string, string>, refused?: "load" | "save") {
    this.texts = texts;
    this.refused = refused;
  }

  load(key: string): string {
    this.refuse("load");
    const text = this.texts[key];
    if (text === undefined) {
      throw new Error(`the test holds no ${key}`);
    }
    return text;
  }

  save(key: string, data: string): void {
    this.refuse("save");
    this.texts[key] = data;
  }

  private refuse(call: "load" | "save"): void {
    if (this.refused === call) {
      throw new Error(`storage refused the ${call}`);
    }
  }
}
