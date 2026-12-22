import { describe, expect, it } from "vitest";
import { createAutosaver } from "./autosave";
import { MemoryStore, readSave } from "./store";
import type { Store } from "./store";

describe("the autosaver", () => {
  it("writes nothing until a save point is marked, then the game as it is at the flush, once", () => {
    const store = new MemoryStore();
    let name = "Pip";
    let captured = false;
    const autosaver = createAutosaver(store, "slot1", () => {
      captured = true;
      return gameOf(name);
    });

    autosaver.flush();
    expect(captured).toBe(false);
    expect(() => readSave(store, "slot1")).toThrow(
      expect.objectContaining({ name: "SaveError", code: "not-found" }),
    );

    autosaver.markDirty();
    name = "Bramble";
    autosaver.markDirty();
    name = "Clover";
    autosaver.flush();
    name = "Dandelion";
    autosaver.flush();

    expect(readSave(store, "slot1").critter.name).toBe("Clover");
  });

  it("tries a failed write again on the next flush", () => {
    const saved = new MemoryStore();
    const full = new Error("storage is full");
    let isFull = true;
    // Stands in for browser storage that is full until something is removed.
    const store: Store = {
      load: (key) => saved.load(key),
      save: (key, data) => {
        if (isFull) {
          throw full;
        }
        saved.save(key, data);
      },
    };
    const autosaver = createAutosaver(store, "slot1", () => gameOf("Pip"));

    autosaver.markDirty();
    expect(() => autosaver.flush()).toThrow(full);

    isFull = false;
    autosaver.flush();

    expect(readSave(store, "slot1").critter.name).toBe("Pip");
  });
});

function gameOf(name: string) {
  return { critter: { name, species: "fox", colour: "red" }, preset: "" };
}
