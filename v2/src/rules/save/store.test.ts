import { describe, expect, it } from "vitest";
import { MemoryStore } from "./store";

describe("a store key", () => {
  const text = '{"version":3,"critter":{"name":"Pip"}}';

  it("may hold a-z, 0-9, - and _", () => {
    const store = new MemoryStore();

    store.save("slot_1-broken", text);

    expect(store.load("slot_1-broken")).toBe(text);
  });

  it.each([
    { name: "is empty", key: "" },
    { name: "points at a parent directory", key: "../x" },
    { name: "points at a subdirectory", key: "a/b" },
    { name: "has a capital letter", key: "Slot1" },
    { name: "has a space", key: "slot 1" },
  ])("is rejected when it $name", ({ key }) => {
    const store = new MemoryStore();
    const invalidKey = expect.objectContaining({
      name: "SaveError",
      code: "invalid-key",
    });

    expect(() => store.save(key, text)).toThrow(invalidKey);
    expect(() => store.load(key)).toThrow(invalidKey);
  });
});
