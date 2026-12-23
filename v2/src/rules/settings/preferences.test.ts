import { describe, expect, it } from "vitest";
import { MemoryStore } from "../save/store";
import type { Store } from "../save/store";
import { loadPreferences, storePreferences } from "./preferences";
import type { Preferences } from "./preferences";

const defaults = {
  sound: true,
  readAloud: true,
  controls: "tap",
  peaceful: false,
  maxPixelRatio: 1.5,
};

describe("the preferences", () => {
  it("survive a reload when all of them are changed", () => {
    const store = new MemoryStore();
    const changed: Preferences = {
      sound: false,
      readAloud: false,
      controls: "pad",
      peaceful: true,
      maxPixelRatio: 2,
    };

    storePreferences(store, changed);

    expect(loadPreferences(store)).toEqual({ preferences: changed });
  });

  it.each([
    {
      name: "v1, which has no pixel ratio cap",
      text: '{"sound":false,"readAloud":true,"controls":"pad","peaceful":true}',
      want: {
        sound: false,
        readAloud: true,
        controls: "pad",
        peaceful: true,
        maxPixelRatio: 1.5,
      },
    },
    {
      name: "a game that only knew the pixel ratio cap",
      text: '{"maxPixelRatio":1}',
      want: { ...defaults, maxPixelRatio: 1 },
    },
  ])("keep the default of what is missing in data from $name", (row) => {
    const store = new MemoryStore();
    store.save("preferences", row.text);

    expect(loadPreferences(store)).toEqual({ preferences: row.want });
  });

  it("are the defaults, without an error, when none are stored", () => {
    expect(loadPreferences(new MemoryStore())).toEqual({
      preferences: defaults,
    });
  });

  it.each([
    { name: "as text that is not JSON", text: "sound=off" },
    {
      name: "with a switch that is not on or off",
      text: '{"sound":false,"peaceful":"yes"}',
    },
    {
      name: "with unknown controls",
      text: '{"sound":false,"controls":"joystick"}',
    },
    {
      name: "with a pixel ratio cap that is not a choice",
      text: '{"sound":false,"maxPixelRatio":3}',
    },
  ])(
    "are the defaults with an error when stored $name, and stay stored",
    ({ text }) => {
      const store = new MemoryStore();
      store.save("preferences", text);

      expect(loadPreferences(store)).toEqual({
        preferences: defaults,
        error: expect.objectContaining({ name: "SaveError", code: "corrupt" }),
      });
      expect(store.load("preferences")).toBe(text);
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

    expect(loadPreferences(store)).toEqual({
      preferences: defaults,
      error: refused,
    });
  });
});
