import { expect, it } from "vitest";
import { MemoryStore, type Store } from "../rules/save/store";
import {
  defaultPreferences,
  loadPreferences,
  storePreferences,
} from "../rules/settings/preferences";
import { createLiveSettings, type Switches } from "./liveSettings";
import { readPreferenceOverrides } from "./settings";

/** Starts the game on this store and URL, and shows how it is switched. */
function startGame(store: Store, search = "") {
  const logged: string[] = [];
  const live = createLiveSettings({
    store,
    overrides: readPreferenceOverrides(search),
    log: (line) => logged.push(line),
  });
  const game: Record<string, boolean | number> = {};
  // Stand in for the sound, the input, the enemies and the WebGL renderer.
  const switches: Switches = {
    setMuted: (muted) => (game.muted = muted),
    setTouchPad: (on) => (game.touchPad = on),
    setPeaceful: (on) => (game.peaceful = on),
    setMaxPixelRatio: (ratio) => (game.maxPixelRatio = ratio),
  };
  live.attach(switches);
  return { live, game, logged };
}

it("changes the game at once, and starts it the same way after a reload", () => {
  const store = new MemoryStore();
  const { live, game } = startGame(store);
  expect(game).toEqual({
    muted: false,
    touchPad: false,
    peaceful: false,
    maxPixelRatio: 1.5,
  });

  live.change({
    sound: false,
    readAloud: false,
    controls: "pad",
    peaceful: true,
    maxPixelRatio: 2,
  });

  const changed = {
    muted: true,
    touchPad: true,
    peaceful: true,
    maxPixelRatio: 2,
  };
  expect(game).toEqual(changed);
  const reloaded = startGame(store);
  expect(reloaded.game).toEqual(changed);
  expect(reloaded.live.current().readAloud).toBe(false);
});

it("plays with what the URL sets, and stores it only once the player changes it", () => {
  const store = new MemoryStore();
  storePreferences(store, defaultPreferences);
  const { live, game } = startGame(store, "?pad&dpr=3");
  expect(game).toMatchObject({ touchPad: true, maxPixelRatio: 3 });

  live.change({ ...live.current(), sound: false });
  expect(game).toMatchObject({ touchPad: true, maxPixelRatio: 3 });
  expect(loadPreferences(store).preferences).toEqual({
    ...defaultPreferences,
    sound: false,
  });

  live.change({ ...live.current(), maxPixelRatio: 1 });
  live.change({ ...live.current(), controls: "tap" });
  live.change({ ...live.current(), controls: "pad" });
  expect(loadPreferences(store).preferences).toEqual({
    ...defaultPreferences,
    sound: false,
    controls: "pad",
    maxPixelRatio: 1,
  });
});

it("turns the joystick off for the run when the URL says so", () => {
  const store = new MemoryStore();
  storePreferences(store, { ...defaultPreferences, controls: "pad" });

  expect(startGame(store).game.touchPad).toBe(true);
  expect(startGame(store, "?pad=0").game.touchPad).toBe(false);
});

it("applies a change that cannot be stored, and logs it", () => {
  // Stands in for a browser whose storage is full.
  const full: Store = {
    load: (key) => new MemoryStore().load(key),
    save() {
      throw new Error("the storage is full");
    },
  };
  const { live, game, logged } = startGame(full);

  live.change({ ...live.current(), controls: "pad" });

  expect(game.touchPad).toBe(true);
  expect(logged).toEqual([expect.stringContaining("the storage is full")]);
});
