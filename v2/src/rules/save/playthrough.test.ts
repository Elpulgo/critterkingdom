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
});

describe("a save that cannot be used", () => {
  const corrupt = '{"version": 3, "critter": ';
  const newer = '{"version": 99, "critter": {"name": "Pip"}}';

  it("is copied unchanged before a new game may overwrite it when it is corrupt", () => {
    const store = new MemoryStore();
    store.save("slot1", corrupt);

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: true,
      problem: expect.stringContaining("slot1-broken"),
    });
    expect(store.load("slot1")).toBe(corrupt);
    expect(store.load("slot1-broken")).toBe(corrupt);
  });

  it("is copied unchanged like a corrupt one when its session is refused", () => {
    const store = new MemoryStore();
    writeSave(store, "slot1", {
      critter: pip,
      preset: "",
      progress: onTheMeadow,
    });
    const text = store.load("slot1");
    const refuse = (state: unknown) => {
      expect(state).toEqual(onTheMeadow.session);
      throw new Error("no such hat");
    };

    expect(loadPlaythrough(store, "slot1", refuse)).toEqual({
      ...newGame,
      autosave: true,
      problem: expect.stringMatching(/no such hat.*slot1-broken/),
    });
    expect(store.load("slot1")).toBe(text);
    expect(store.load("slot1-broken")).toBe(text);
  });

  it("is never overwritten when it is corrupt and cannot be copied", () => {
    // Stands in for browser storage that is full.
    const store: Store = {
      load: () => corrupt,
      save: () => {
        throw new Error("storage is full");
      },
    };

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: false,
      problem: expect.stringContaining("storage is full"),
    });
  });

  it("is left alone when it is from a newer game", () => {
    const store = new MemoryStore();
    store.save("slot1", newer);

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: false,
      problem: expect.stringContaining("version 99"),
    });
    expect(store.load("slot1")).toBe(newer);
    expect(() => store.load("slot1-broken")).toThrow(
      expect.objectContaining({ name: "SaveError", code: "not-found" }),
    );
  });

  it("is left alone when the store fails to load it", () => {
    const written: string[] = [];
    // Stands in for browser storage that throws when it is read.
    const store: Store = {
      load: () => {
        throw new Error("storage refused the read");
      },
      save: (key) => {
        written.push(key);
      },
    };

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      autosave: false,
      problem: expect.stringContaining("storage refused the read"),
    });
    expect(written).toEqual([]);
  });
});
