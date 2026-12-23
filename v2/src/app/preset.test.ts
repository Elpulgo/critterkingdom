import { expect, it } from "vitest";
import type { Preset } from "../rules/combat/enemies";
import { Vec } from "../rules/geom/geom";
import { MemoryStore, readSave, type Store } from "../rules/save/store";
import {
  defaultPreferences,
  loadPreferences,
  storePreferences,
} from "../rules/settings/preferences";
import { createLiveSettings } from "./liveSettings";
import { choosePreset, createAgePreset } from "./preset";
import { openSaving } from "./save/saving";
import { readPreferenceOverrides, readSettings } from "./settings";

/** Starts the game in slot 1 of this store, with this query in the URL. */
function startGame(store: Store, search = "") {
  const { preset: option, guideArrow: arrow } = readSettings(search);
  const log = () => {};
  const liveSettings = createLiveSettings({
    store,
    overrides: readPreferenceOverrides(search),
    log,
  });
  const saving = openSaving({ store, slot: 1, log });
  const game = { pickerOpen: false, joystick: false };
  // Stands in for the player's input.
  liveSettings.attach({ setTouchPad: (on) => (game.joystick = on) });
  const agePreset = createAgePreset({
    option,
    arrow,
    saving,
    liveSettings,
    // Stands in for the page, which these tests do not need.
    screens: {
      show: () => (game.pickerOpen = true),
      hide: () => (game.pickerOpen = false),
    },
    picker: { element: {} as HTMLElement },
    log,
  });
  agePreset.start();
  const endTick = () =>
    saving.flush({ map: "village", position: new Vec(10, 5) });
  return { agePreset, liveSettings, game, endTick };
}

it.each<{ name: string; option?: string; saved: string; want?: Preset }>([
  {
    name: "uses the start option when nothing is saved",
    option: "little-explorer",
    saved: "",
    want: "little-explorer",
  },
  {
    name: "uses the start option before the saved preset",
    option: "explorer",
    saved: "little-explorer",
    want: "explorer",
  },
  {
    name: "uses the start option before a saved text that is no preset",
    option: "little-explorer",
    saved: "grown-up",
    want: "little-explorer",
  },
  {
    name: "plays as Explorer for a start option that is no preset",
    option: "toddler",
    saved: "little-explorer",
    want: "explorer",
  },
  {
    name: "uses a saved Little Explorer",
    saved: "little-explorer",
    want: "little-explorer",
  },
  { name: "uses a saved Explorer", saved: "explorer", want: "explorer" },
  { name: "asks when nothing is saved", saved: "", want: undefined },
  {
    name: "asks when the saved text is no preset",
    saved: "grown-up",
    want: undefined,
  },
])("a start $name", ({ option, saved, want }) => {
  expect(choosePreset(option, saved, () => {})).toBe(want);
});

it("a new slot asks once, and the next start plays on the saved pick", () => {
  const store = new MemoryStore();
  const first = startGame(store);
  expect(first.game.pickerOpen).toBe(true);
  expect(first.agePreset.isAsking()).toBe(true);

  first.agePreset.pick("little-explorer");
  first.endTick();

  expect(first.game.pickerOpen).toBe(false);
  expect(first.agePreset.isAsking()).toBe(false);
  expect(readSave(store, "slot1").preset).toBe("little-explorer");

  const second = startGame(store);
  expect(second.game.pickerOpen).toBe(false);
  expect(second.agePreset.isAsking()).toBe(false);
  expect(second.agePreset.showsArrow()).toBe(true);
});

it("the preset in the URL is played without asking, and replaces the saved one", () => {
  const store = new MemoryStore();
  startGame(store, "?preset=little-explorer").endTick();
  expect(readSave(store, "slot1").preset).toBe("little-explorer");

  const { agePreset, endTick } = startGame(store, "?preset=explorer");
  endTick();

  expect(agePreset.isAsking()).toBe(false);
  expect(readSave(store, "slot1").preset).toBe("explorer");
});

it.each([
  { search: "?preset=little-explorer", arrow: true },
  { search: "?preset=explorer", arrow: false },
  { search: "?preset=little-explorer&arrow=0", arrow: false },
  { search: "?preset=explorer&arrow", arrow: true },
])("the guide arrow is $arrow for '$search'", ({ search, arrow }) => {
  const { agePreset } = startGame(new MemoryStore(), search);

  expect(agePreset.showsArrow()).toBe(arrow);
});

it.each([
  { search: "?preset=little-explorer", joystick: false },
  { search: "?preset=little-explorer&pad", joystick: false },
  { search: "?preset=explorer", joystick: true },
])(
  "a player who chose the joystick plays with it $joystick for '$search', and it stays stored",
  ({ search, joystick }) => {
    const store = new MemoryStore();
    storePreferences(store, { ...defaultPreferences, controls: "pad" });

    const { game, liveSettings } = startGame(store, search);
    expect(game.joystick).toBe(joystick);
    // The preset is the slot's, and the preferences are the whole device's.
    liveSettings.change({ ...liveSettings.current(), sound: false });

    expect(loadPreferences(store).preferences).toEqual({
      ...defaultPreferences,
      controls: "pad",
      sound: false,
    });
  },
);
