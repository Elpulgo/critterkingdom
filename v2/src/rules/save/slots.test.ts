import { describe, expect, it } from "vitest";
import { readSlots, slotKey } from "./slots";
import { MemoryStore, writeSave } from "./store";
import type { Store } from "./store";

describe("the save slots", () => {
  it("are empty but for the one that was saved in", () => {
    const store = new MemoryStore();
    const bunny = { name: "Tuva", species: "bunny", colour: "cream" };
    writeSave(store, "slot2", { critter: bunny, preset: "" });

    expect(readSlots(store)).toEqual([
      { number: 1, state: "empty" },
      { number: 2, state: "filled", critter: bunny },
      { number: 3, state: "empty" },
    ]);
  });

  it.each([
    { name: "corrupt", text: '{"version":3,"crit\0ter', code: "corrupt" },
    {
      name: "from a newer game",
      text: '{"version":99,"critter":{"name":"Pip","species":"fox","colour":"orange"}}',
      code: "newer-version",
    },
  ])(
    "report a save that is $name as unreadable and leave it as it is",
    ({ text, code }) => {
      const store = new MemoryStore();
      store.save("slot3", text);

      expect(readSlots(store)).toEqual([
        { number: 1, state: "empty" },
        { number: 2, state: "empty" },
        {
          number: 3,
          state: "unreadable",
          error: expect.objectContaining({ name: "SaveError", code }),
        },
      ]);
      expect(store.load("slot3")).toBe(text);
    },
  );

  it("are not taken for empty when the store fails, nor written to", () => {
    const refused = new Error("storage refused the read");
    const written: string[] = [];
    // Stands in for browser storage that throws when it is read.
    const store: Store = {
      load: () => {
        throw refused;
      },
      save: (key) => {
        written.push(key);
      },
    };

    expect(readSlots(store)).toEqual([
      { number: 1, state: "unreadable", error: refused },
      { number: 2, state: "unreadable", error: refused },
      { number: 3, state: "unreadable", error: refused },
    ]);
    expect(written).toEqual([]);
  });
});

describe("a slot key", () => {
  it.each([
    { slot: 1, key: "slot1" },
    { slot: 2, key: "slot2" },
    { slot: 3, key: "slot3" },
  ])("of slot $slot is $key", ({ slot, key }) => {
    expect(slotKey(slot)).toBe(key);
  });

  it.each([-1, 0, 1.5, 4, 10])("does not exist for slot %d", (slot) => {
    expect(() => slotKey(slot)).toThrow(
      expect.objectContaining({ name: "SaveError", code: "invalid-slot" }),
    );
  });
});
