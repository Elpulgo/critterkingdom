import { describe, expect, it } from "vitest";
import { readSave, writeSave } from "../../rules/save/store";
import { createLocalStorageStore, openStore } from "./localStorageStore";

const PREFIX = "critterkingdom.v2.save.";

const PIP = {
  critter: { name: "Pip", species: "fox", colour: "red" },
  preset: "explorer",
  progress: { map: "woods", x: 10, y: 5.5 },
};

describe("saving in the browser's localStorage", () => {
  it("reads a written save game back identical, kept under v2's key only", () => {
    const { storage, items } = fakeStorage();
    const logged: string[] = [];
    const store = openStore(
      () => storage,
      (message) => logged.push(message),
    );

    writeSave(store, "slot1", PIP);

    expect(readSave(store, "slot1")).toEqual({ version: 3, ...PIP });
    expect([...items.keys()]).toEqual(["critterkingdom.v2.save.slot1"]);
    expect(logged).toEqual([]);
  });

  it("continues v1's save under v2's key and leaves v1's as it was", () => {
    const v1Save =
      '{"version":2,"critter":{"name":"Pip","species":"fox","colour":"red"}}';
    const { storage, items } = fakeStorage();
    items.set("critterkingdom.save.slot1", v1Save);
    const store = openStore(() => storage);

    const loaded = readSave(store, "slot1");
    expect(loaded.critter).toEqual(PIP.critter);
    writeSave(store, "slot1", loaded);

    expect([...items.keys()]).toEqual([
      "critterkingdom.save.slot1",
      "critterkingdom.v2.save.slot1",
    ]);
    expect(items.get("critterkingdom.save.slot1")).toBe(v1Save);
  });

  it("reports a slot without a save as not found", () => {
    const store = createLocalStorageStore(fakeStorage().storage, PREFIX);

    expect(() => readSave(store, "slot1")).toThrow(saveError("not-found"));
  });

  it("reports a corrupt save and leaves it unchanged", () => {
    const garbage = '{"version":3,"crit';
    const { storage, items } = fakeStorage();
    items.set("critterkingdom.v2.save.slot1", garbage);
    const store = createLocalStorageStore(storage, PREFIX);

    expect(() => readSave(store, "slot1")).toThrow(saveError("corrupt"));

    expect(items.get("critterkingdom.v2.save.slot1")).toBe(garbage);
  });

  it.each(["", "../x", "a/b", "Slot 1"])("rejects the key %j", (key) => {
    const { storage, items } = fakeStorage();
    const store = createLocalStorageStore(storage, PREFIX);

    expect(() => store.save(key, "{}")).toThrow(saveError("invalid-key"));
    expect(() => store.load(key)).toThrow(saveError("invalid-key"));
    expect(items.size).toBe(0);
  });

  it("reports a full storage as an error that names the save", () => {
    // Stands in for a browser localStorage whose quota is used up.
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("over quota", "QuotaExceededError");
      },
    };
    const store = createLocalStorageStore(full, PREFIX);

    expect(() => writeSave(store, "slot1", PIP)).toThrow(
      /slot1.*QuotaExceededError/,
    );
  });
});

describe("without a usable localStorage", () => {
  it.each([
    {
      name: "reading it throws",
      getStorage: () => {
        throw new DOMException("access is denied", "SecurityError");
      },
      why: "SecurityError",
    },
    { name: "it is null", getStorage: () => null, why: "no localStorage" },
    {
      name: "it is undefined",
      getStorage: () => undefined,
      why: "no localStorage",
    },
  ])(
    "saves are kept for this visit and the reason is logged when $name",
    ({ getStorage, why }) => {
      const logged: string[] = [];
      const store = openStore(getStorage, (message) => logged.push(message));

      writeSave(store, "slot1", PIP);

      expect(readSave(store, "slot1")).toEqual({ version: 3, ...PIP });
      expect(logged).toEqual([expect.stringContaining(why)]);
    },
  );
});

/** Stands in for the browser's localStorage, which Node does not have. */
function fakeStorage() {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
  return { storage, items };
}

function saveError(code: string) {
  return expect.objectContaining({ name: "SaveError", code });
}
