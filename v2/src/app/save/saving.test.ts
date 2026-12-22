import { describe, expect, it } from "vitest";
import { Vec } from "../../rules/geom/geom";
import { writeSettings } from "../../rules/save/settings";
import { MemoryStore, readSave, writeSave } from "../../rules/save/store";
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
    expect(saving.start).toEqual({ map: "meadow", position: new Vec(3, 4) });
    saving.saveNow({ map: "meadow", position: new Vec(5, 6) });

    expect(readSave(store, "slot2")).toEqual({
      version: 3,
      critter: { ...PIP, name: "Bramble" },
      preset: "little-explorer",
      progress: { map: "meadow", x: 5, y: 6, session },
    });
    expect(readSave(store, "slot1")).toEqual({ version: 3, ...inTheVillage });
  });

  it("opens the map named in the URL at its own spawn instead of the saved place", () => {
    const store = new MemoryStore();
    writeSave(store, "slot1", inTheVillage);

    expect(openSaving({ store, mapOverride: "woods" }).start).toEqual({
      map: "woods",
    });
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
