import { describe, expect, it } from "vitest";
import { readSettings, writeSettings } from "./settings";
import { MemoryStore } from "./store";
import type { Store } from "./store";

const defaults = { version: 1, lang: "", lastSlot: 0 };

describe("the device settings", () => {
  it.each([
    { name: "a language and a last slot", lang: "en", lastSlot: 2 },
    { name: "the last of the slots", lang: "sv", lastSlot: 3 },
    { name: "nothing chosen yet", lang: "", lastSlot: 0 },
  ])("read back as they were written, with $name", ({ lang, lastSlot }) => {
    const store = new MemoryStore();

    writeSettings(store, { lang, lastSlot });

    expect(readSettings(store)).toEqual({
      settings: { version: 1, lang, lastSlot },
    });
  });

  it("are the defaults, without an error, when none are stored", () => {
    expect(readSettings(new MemoryStore())).toEqual({ settings: defaults });
  });

  it.each([
    {
      name: "cut off",
      text: '{"version":1,"lang":"en"',
      code: "corrupt",
    },
    {
      name: "without a version",
      text: '{"lang":"en","lastSlot":1}',
      code: "corrupt",
    },
    {
      name: "with a last slot above the slots",
      text: '{"version":1,"lang":"en","lastSlot":4}',
      code: "corrupt",
    },
    {
      name: "with a last slot below zero",
      text: '{"version":1,"lang":"en","lastSlot":-1}',
      code: "corrupt",
    },
    {
      name: "with a language that is not a text",
      text: '{"version":1,"lang":5,"lastSlot":1}',
      code: "corrupt",
    },
    {
      name: "from a newer game",
      text: '{"version":2,"lang":"en","lastSlot":1}',
      code: "newer-version",
    },
  ])(
    "are the defaults with an error when stored $name, and stay stored",
    ({ text, code }) => {
      const store = new MemoryStore();
      store.save("settings", text);

      expect(readSettings(store)).toEqual({
        settings: defaults,
        error: expect.objectContaining({ name: "SaveError", code }),
      });
      expect(store.load("settings")).toBe(text);
    },
  );

  it("are the defaults with the store's error when the store fails", () => {
    const refused = new Error("storage refused the read");
    // Stands in for browser storage that throws when it is read.
    const store: Store = {
      load: () => {
        throw refused;
      },
      save: () => {},
    };

    expect(readSettings(store)).toEqual({ settings: defaults, error: refused });
  });

  it.each([-1, 1.5, 4])(
    "are not written with last slot %d, which does not exist",
    (lastSlot) => {
      const store = new MemoryStore();
      writeSettings(store, { lang: "sv", lastSlot: 1 });

      expect(() => writeSettings(store, { lang: "en", lastSlot })).toThrow(
        expect.objectContaining({ name: "SaveError", code: "invalid-slot" }),
      );
      expect(readSettings(store)).toEqual({
        settings: { version: 1, lang: "sv", lastSlot: 1 },
      });
    },
  );
});
