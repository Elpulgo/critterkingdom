import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadPlaythrough } from "./playthrough";
import { readSettings, writeSettings } from "./settings";
import { MemoryStore, writeSave } from "./store";
import type { Store } from "./store";
import { withV1Fallback } from "./v1Fallback";

const pip = { name: "Pip", species: "fox", colour: "red" };
const bramble = { name: "Bramble", species: "hedgehog", colour: "brown" };

/** What a slot without a usable save starts with. */
const newGame = {
  critter: { name: "", species: "", colour: "" },
  preset: "",
  autosave: true,
};

/**
 * version2.json and settings.json were written by v1's own code, after
 * playing its quests; version1.json is the save in v1's migration test.
 */
const v1Save = readV1File("version2.json");

describe("a slot saved only in v1", () => {
  it("resumes v1's game, with its position in tiles", () => {
    const { store } = openBoth({ slot1: v1Save });

    expect(loadPlaythrough(store, "slot1")).toEqual({
      critter: pip,
      preset: "explorer",
      progress: {
        map: "meadow",
        x: 22.578125,
        y: 18.46875,
        session: JSON.parse(v1Save).progress.session,
      },
      autosave: true,
    });
  });

  it("resumes the critter of a version 1 save", () => {
    const { store } = openBoth({ slot1: readV1File("version1.json") });

    expect(loadPlaythrough(store, "slot1")).toEqual({
      critter: pip,
      preset: "",
      autosave: true,
    });
  });

  it("is read from v2 once it is saved there, and v1's save stays as it was", () => {
    const { store, v2, v1 } = openBoth({ slot1: v1Save });

    writeSave(store, "slot1", { critter: bramble, preset: "" });

    expect(loadPlaythrough(store, "slot1").critter).toEqual(bramble);
    expect(loadPlaythrough(v2, "slot1").critter).toEqual(bramble);
    expect(v1.load("slot1")).toBe(v1Save);
  });

  it("has a corrupt save copied to v2 only, and v1's stays as it was", () => {
    const corrupt = v1Save.slice(0, 100);
    const { store, v2, v1 } = openBoth({ slot1: corrupt });

    expect(loadPlaythrough(store, "slot1")).toEqual({
      ...newGame,
      problem: expect.stringContaining("slot1-broken"),
    });

    expect(v2.load("slot1-broken")).toBe(corrupt);
    expect(v1.load("slot1")).toBe(corrupt);
    expect(() => v1.load("slot1-broken")).toThrow(notFound);
  });

  it("starts a new game when the save is in a format newer than v2 knows of v1", () => {
    const { store } = openBoth({
      slot1: v1Save.replace('"version":2', '"version":3'),
    });

    expect(() => store.load("slot1")).toThrow(notFound);
    expect(loadPlaythrough(store, "slot1")).toEqual(newGame);
  });
});

it("an unreadable v2 save is not hidden behind v1's save", () => {
  const { store, v2 } = openBoth({ slot1: v1Save });
  v2.save("slot1", '{"version":3,"crit');

  expect(loadPlaythrough(store, "slot1")).toEqual({
    ...newGame,
    problem: expect.stringContaining("corrupt"),
  });
});

it("a v2 save that cannot be loaded is not hidden behind v1's save", () => {
  const { v1 } = openBoth({ slot1: v1Save });
  // Stands in for browser storage that throws when it is read.
  const failing: Store = {
    load: () => {
      throw new Error("storage refused the read");
    },
    save: () => {},
  };

  expect(loadPlaythrough(withV1Fallback(failing, v1), "slot1")).toEqual({
    ...newGame,
    autosave: false,
    problem: expect.stringContaining("storage refused the read"),
  });
});

it("a slot saved in neither game is empty", () => {
  const { store } = openBoth({});

  expect(loadPlaythrough(store, "slot1")).toEqual(newGame);
});

describe("v1's device settings", () => {
  const v1Settings = readV1File("settings.json");

  it("are used until v2 has its own", () => {
    const { store, v1 } = openBoth({ settings: v1Settings });

    expect(readSettings(store)).toEqual({
      settings: { version: 1, lang: "sv", lastSlot: 2 },
    });

    writeSettings(store, { lang: "en", lastSlot: 1 });

    expect(readSettings(store)).toEqual({
      settings: { version: 1, lang: "en", lastSlot: 1 },
    });
    expect(v1.load("settings")).toBe(v1Settings);
  });

  it("are ignored in a format newer than v2 knows of v1", () => {
    const { store } = openBoth({
      settings: v1Settings.replace('"version":1', '"version":2'),
    });

    expect(() => store.load("settings")).toThrow(notFound);
    expect(readSettings(store)).toEqual({
      settings: { version: 1, lang: "", lastSlot: 0 },
    });
  });
});

const notFound = expect.objectContaining({
  name: "SaveError",
  code: "not-found",
});

/** An empty v2 store that falls back to a v1 store holding the texts. */
function openBoth(inV1: Record<string, string>) {
  const v1 = new MemoryStore();
  for (const [key, text] of Object.entries(inV1)) {
    v1.save(key, text);
  }
  const v2 = new MemoryStore();
  return { store: withV1Fallback(v2, v1), v2, v1 };
}

function readV1File(name: string): string {
  const url = new URL(`./testdata/v1/${name}`, import.meta.url);
  return readFileSync(fileURLToPath(url), "utf8");
}
