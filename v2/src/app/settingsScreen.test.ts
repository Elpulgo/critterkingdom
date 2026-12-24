import { expect, it } from "vitest";
import type { Lang } from "../rules/i18n/i18n";
import { readSettings, writeSettings } from "../rules/save/settings";
import { MemoryStore, type Store } from "../rules/save/store";
import { createLiveSettings } from "./liveSettings";
import { createSettingsScreen } from "./settingsScreen";
import { startLanguage } from "./startLanguage";

/** The settings of a game that is running in Swedish on this store. */
function playInSwedish(store: Store) {
  const happened: string[] = [];
  const log = (line: string) => happened.push(line);
  const settingsScreen = createSettingsScreen({
    store,
    liveSettings: createLiveSettings({ store, log }),
    lang: "sv",
    screens: { show() {} },
    // Stands in for the page, which this test does not need.
    view: { element: {} as HTMLElement, show() {} },
    leave() {},
    saveGame: () => happened.push("saved the game"),
    // Stands in for the browser's reload.
    reload: () => happened.push(`reloaded in ${nextLanguage(store)}`),
    log,
  });
  return { settingsScreen, happened };
}

/** The language that the game starts in without `?lang=`. */
function nextLanguage(store: Store): Lang {
  return startLanguage(undefined, readSettings(store).settings.lang);
}

it("choosing English saves the game and starts again in English, on the same last slot", () => {
  const store = new MemoryStore();
  writeSettings(store, { lang: "sv", lastSlot: 2 });
  const { settingsScreen, happened } = playInSwedish(store);

  settingsScreen.chooseLang("en");

  expect(happened).toEqual(["saved the game", "reloaded in en"]);
  expect(readSettings(store).settings).toMatchObject({
    lang: "en",
    lastSlot: 2,
  });
});

it("choosing the language that the game runs in keeps it without starting again", () => {
  const store = new MemoryStore();
  // As when the game was opened with ?lang=sv.
  writeSettings(store, { lang: "en", lastSlot: 1 });
  const { settingsScreen, happened } = playInSwedish(store);

  settingsScreen.chooseLang("sv");

  expect(happened).toEqual([]);
  expect(nextLanguage(store)).toBe("sv");
});

it("the game goes on when the browser cannot keep the language", () => {
  const store = new MemoryStore();
  const full: Store = {
    load: (key) => store.load(key),
    save() {
      throw new Error("the disk is full");
    },
  };
  const { settingsScreen, happened } = playInSwedish(full);

  settingsScreen.chooseLang("en");

  expect(happened).toEqual([
    "device settings: Error: the disk is full; the language stays sv",
  ]);
});
