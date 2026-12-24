import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Vec } from "../../rules/geom/geom";
import { parseCatalog } from "../../rules/inventory/catalog";
import { parseQuest } from "../../rules/quest/definition";
import { writeSettings } from "../../rules/save/settings";
import {
  MemoryStore,
  readSave,
  type Store,
  writeSave,
} from "../../rules/save/store";
import { createSession, restoreSession } from "../../rules/session/session";
import { openStore } from "./localStorageStore";
import { openSaving } from "./saving";

const PIP = { name: "Pip", species: "fox", colour: "red" };

const inTheVillage = {
  critter: PIP,
  preset: "explorer",
  progress: { map: "village", x: 10, y: 5.5 },
};

describe("closing the game and opening it again", () => {
  it("continues on the saved map at the saved position", () => {
    const browser = fakeStorage();
    const first = openSaving({ store: openStore(() => browser.storage) });
    expect(first.start).toEqual({ map: "village" });

    first.saveNow({ map: "woods", position: new Vec(12.25, 7.5) });
    const second = openSaving({ store: openStore(() => browser.storage) });

    expect(second.start).toEqual({
      map: "woods",
      position: new Vec(12.25, 7.5),
    });
    expect([...browser.items.keys()]).toEqual(["critterkingdom.v2.save.slot1"]);
    expect(
      JSON.parse(browser.items.get("critterkingdom.v2.save.slot1")!),
    ).toMatchObject({
      version: 3,
      progress: { map: "woods", x: 12.25, y: 7.5 },
    });
  });

  it("plays the slot that was played last and keeps what else is saved in it", () => {
    const store = new MemoryStore();
    const session = { inventory: { items: { berry: 2 } } };
    writeSettings(store, { lang: "sv", lastSlot: 2 });
    writeSave(store, "slot1", inTheVillage);
    writeSave(store, "slot2", {
      critter: { ...PIP, name: "Bramble" },
      preset: "little-explorer",
      progress: { map: "meadow", x: 3, y: 4, session },
    });

    const saving = openSaving({ store });
    expect(saving.start).toEqual({
      map: "meadow",
      position: new Vec(3, 4),
      session,
    });
    saving.saveNow({ map: "meadow", position: new Vec(5, 6) });

    expect(readSave(store, "slot2")).toEqual({
      version: 3,
      critter: { ...PIP, name: "Bramble" },
      preset: "little-explorer",
      progress: { map: "meadow", x: 5, y: 6, session },
    });
    expect(readSave(store, "slot1")).toEqual({ version: 3, ...inTheVillage });
  });

  it("plays the slot it is asked for, whichever was played last", () => {
    const store = new MemoryStore();
    const bunny = { name: "Bramble", species: "bunny", colour: "grey" };
    writeSettings(store, { lang: "sv", lastSlot: 1 });
    writeSave(store, "slot1", inTheVillage);
    writeSave(store, "slot2", {
      critter: bunny,
      preset: "",
      progress: { map: "meadow", x: 3, y: 4 },
    });
    const slot1 = store.load("slot1");

    const saving = openSaving({ store, slot: 2 });
    expect(saving.start).toEqual({ map: "meadow", position: new Vec(3, 4) });
    expect(saving.critter).toEqual(bunny);
    saving.saveNow({ map: "woods", position: new Vec(5, 6) });

    expect(readSave(store, "slot2")).toEqual({
      version: 3,
      critter: bunny,
      preset: "",
      progress: { map: "woods", x: 5, y: 6 },
    });
    expect(store.load("slot1")).toBe(slot1);
  });

  it.each([
    { saved: "little-explorer", played: "little-explorer" },
    { saved: "", played: "explorer" },
    { saved: "grown-up", played: "explorer" },
  ])(
    'plays a slot with the preset "$saved" on $played, and leaves it in the slot',
    ({ saved, played }) => {
      const store = new MemoryStore();
      writeSave(store, "slot1", { ...inTheVillage, preset: saved });

      const saving = openSaving({ store });
      saving.saveNow({ map: "village", position: new Vec(3, 4) });

      expect(saving.preset).toBe(played);
      expect(readSave(store, "slot1").preset).toBe(saved);
    },
  );

  it("opens the map named in the URL at its own spawn instead of the saved place", () => {
    const store = new MemoryStore();
    writeSave(store, "slot1", inTheVillage);

    expect(openSaving({ store, mapOverride: "woods" }).start).toEqual({
      map: "woods",
    });
  });
});

describe("the saved session", () => {
  const assets = new URL("../../../../assets/data/", import.meta.url);
  const json = (path: string): unknown =>
    JSON.parse(readFileSync(new URL(path, assets), "utf8"));
  const quests = readdirSync(new URL("quests/", assets)).map((file) =>
    parseQuest(json(`quests/${file}`)),
  );
  const items = parseCatalog(json("items.json"));
  const restore = (state: unknown) => restoreSession(quests, items, state);

  const here = { map: "meadow", position: new Vec(3, 4) };

  it("has the quest accepted and the item picked up before the page closed", () => {
    const store = new MemoryStore();
    const berry = { map: "meadow", objectId: 158 };
    const first = openSaving({ store, checkSession: restore });
    expect(first.start).toStrictEqual({ map: "village" });
    const session = createSession(quests, items);
    first.useSession(() => session.snapshot());
    session.onSavePoint(() => first.markDirty());

    session.startQuest("berry_pie");
    first.flush(here);
    session.collect(berry, "berry");
    first.flush(here);

    const second = openSaving({ store, checkSession: restore });
    const restored = restore(second.start.session);
    expect(
      restored.questEntries().filter(({ status }) => status === "active"),
    ).toMatchObject([{ quest: { id: "berry_pie" }, step: 0, count: 1 }]);
    expect(restored.itemCount("berry")).toBe(1);
    expect(restored.itemShown(berry, "")).toBe(false);

    // The map named in the URL replaces the place, not the session.
    expect(openSaving({ store, mapOverride: "woods" }).start).toEqual({
      map: "woods",
      session: second.start.session,
    });
  });

  const refused = {
    ...inTheVillage,
    progress: {
      ...inTheVillage.progress,
      map: "meadow",
      session: { inventory: { items: { acorn: 1 } } },
    },
  };

  it("is kept aside when the game data cannot hold it, and a new game starts in the slot", () => {
    const store = new MemoryStore();
    writeSave(store, "slot1", refused);
    const text = store.load("slot1");
    const logged: string[] = [];

    const saving = openSaving({
      store,
      checkSession: restore,
      log: (line) => logged.push(line),
    });
    saving.saveNow(here);

    expect(saving.start).toStrictEqual({ map: "village" });
    expect(store.load("slot1-broken")).toBe(text);
    expect(readSave(store, "slot1")).toEqual({
      version: 3,
      critter: { name: "", species: "", colour: "" },
      preset: "",
      progress: { map: "meadow", x: 3, y: 4 },
    });
    expect(logged).toEqual([expect.stringContaining('"acorn": unknown item')]);
  });

  it("is never overwritten when the game data cannot hold it and it cannot be kept aside", () => {
    const slots = new MemoryStore();
    writeSave(slots, "slot1", refused);
    const text = slots.load("slot1");
    // Stands in for browser storage that has no room for one more key.
    const store: Store = {
      load: (key) => slots.load(key),
      save(key, data) {
        if (key !== "slot1") {
          throw new Error("storage is full");
        }
        slots.save(key, data);
      },
    };

    const saving = openSaving({ store, checkSession: restore, log: () => {} });
    saving.useSession(() => createSession(quests, items).snapshot());
    saving.saveNow(here);

    expect(saving.start).toStrictEqual({ map: "village" });
    expect(slots.load("slot1")).toBe(text);
  });
});

describe("saving during play", () => {
  const here = { map: "village", position: new Vec(1, 2) };

  it("never writes to a slot that holds a save from a newer game", () => {
    const newer = '{"version":99,"critter":{"name":"Pip"}}';
    const store = new MemoryStore();
    store.save("slot1", newer);
    const logged: string[] = [];
    const saving = openSaving({ store, log: (line) => logged.push(line) });

    saving.markDirty();
    saving.flush(here);
    saving.saveNow(here);

    expect(saving.start).toEqual({ map: "village" });
    expect(store.load("slot1")).toBe(newer);
    expect(logged).toEqual([expect.stringContaining("version 99")]);
  });

  it("logs a full storage once and saves when there is room again", () => {
    const browser = fakeStorage();
    const store = openStore(() => browser.storage);
    const logged: string[] = [];
    const saving = openSaving({ store, log: (line) => logged.push(line) });

    browser.isFull = true;
    saving.saveNow(here);
    saving.flush(here);
    saving.flush(here);
    expect(logged).toEqual([expect.stringContaining("QuotaExceededError")]);

    browser.isFull = false;
    saving.flush({ map: "village", position: new Vec(3, 4) });
    expect(readSave(store, "slot1").progress).toEqual({
      map: "village",
      x: 3,
      y: 4,
    });

    // It is news again when the storage fills up once more.
    browser.isFull = true;
    saving.saveNow(here);
    expect(logged).toHaveLength(2);
  });

  it("asks for persistent storage once, when the first save is written", () => {
    const browser = fakeStorage();
    let requests = 0;
    const saving = openSaving({
      store: openStore(() => browser.storage),
      // Stands in for navigator.storage; every request starts with persisted().
      storageManager: {
        persisted: () => {
          requests++;
          return Promise.resolve(false);
        },
        persist: () => Promise.resolve(false),
      },
      log: () => {},
    });

    saving.flush(here);
    browser.isFull = true;
    saving.saveNow(here);
    expect(requests).toBe(0);

    browser.isFull = false;
    saving.flush(here);
    expect(requests).toBe(1);

    saving.saveNow(here);
    expect(requests).toBe(1);
  });
});

/** Stands in for the browser's localStorage, which can run full. */
function fakeStorage() {
  const items = new Map<string, string>();
  const browser = {
    items,
    isFull: false,
    storage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (browser.isFull) {
          throw new DOMException("over quota", "QuotaExceededError");
        }
        items.set(key, value);
      },
    },
  };
  return browser;
}
