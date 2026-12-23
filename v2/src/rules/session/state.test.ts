import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest } from "../quest/definition";
import { createSession } from "./session";
import { restoreSession, snapshotSession } from "./state";

const catalog = parseCatalog(
  ["berry", "cookie", "grandmas_hat"].map((id) => ({
    id,
    name: { en: id, sv: id },
    icon: id,
    hat: id === "grandmas_hat",
  })),
);

const quests = [
  {
    id: "berry_pie",
    steps: [
      { type: "collect", item: "berry", count: 5 },
      { type: "talk", npc: "baker_badger" },
    ],
  },
  {
    id: "missing_hat",
    steps: [{ type: "collect", item: "grandmas_hat", count: 1 }],
    reward: { sticker: "hat_hero", item: "cookie" },
  },
  {
    id: "firefly_light",
    steps: [
      { type: "talk", npc: "pip_mouse", companion: "firefly", time: "night" },
    ],
  },
].map(parseQuest);

const inMeadow = (objectId: number) => ({ map: "meadow", objectId });

/**
 * The Missing Hat is done and its hat worn, Berry Pie has 2 of its 5 berries,
 * and the firefly is along for the third quest.
 */
function gameInProgress() {
  const session = createSession(quests, catalog, { companion: "firefly" });
  session.startQuest("missing_hat");
  session.startQuest("berry_pie");
  session.collect(inMeadow(12), "berry");
  session.collect(inMeadow(9), "grandmas_hat");
  // Only now, since just two side quests may be active at once.
  session.startQuest("firefly_light");
  session.collect({ map: "forest", objectId: 20 }, "berry");
  session.wearHat("grandmas_hat");
  return session;
}

/** What a save made of gameInProgress holds. */
const savedInProgress = {
  quests: {
    quests: {
      berry_pie: { status: "active", step: 0, count: 2 },
      missing_hat: { status: "done" },
      firefly_light: { status: "active", step: 0, count: 0 },
    },
  },
  inventory: {
    items: { berry: 2, cookie: 1, grandmas_hat: 1 },
    stickers: ["hat_hero"],
    companion: "firefly",
    weapons: [],
    hat: "grandmas_hat",
  },
  picked: [
    { map: "forest", object: 20 },
    { map: "meadow", object: 9 },
    { map: "meadow", object: 12 },
  ],
};

describe("a session restored from its saved state", () => {
  it("plays on from where it was saved", () => {
    const saved = JSON.parse(JSON.stringify(snapshotSession(gameInProgress())));
    expect(saved).toEqual(savedInProgress);

    const restored = restoreSession(quests, catalog, saved, () => "night");

    expect(restored.questStatus("missing_hat")).toBe("done");
    expect(restored.itemCount("berry")).toBe(2);
    expect(restored.itemCount("cookie")).toBe(1);
    expect(restored.stickers()).toEqual(["hat_hero"]);
    expect(restored.inventory().hat()).toBe("grandmas_hat");
    // An object id counts only on its own map.
    expect(restored.itemShown({ map: "forest", objectId: 20 }, "")).toBe(false);
    expect(restored.itemShown(inMeadow(20), "")).toBe(true);
    expect(() => restored.collect(inMeadow(12), "berry")).toThrow(
      "already picked up",
    );

    const changes: unknown[] = [];
    restored.onChange((change) => changes.push(change));
    restored.collect(inMeadow(5), "berry");
    expect(changes).toEqual([
      { quest: "berry_pie", kind: "progressed", step: 0, count: 3, need: 5 },
    ]);
    // This talk counts only with the firefly along and at night.
    restored.talkTo("pip_mouse");
    expect(restored.questStatus("firefly_light")).toBe("done");
  });

  it("leaves the saved state as it was when play goes on", () => {
    const session = gameInProgress();
    const state = snapshotSession(session);

    session.collect(inMeadow(5), "berry");
    session.takeOffHat();
    const restored = restoreSession(quests, catalog, state);
    restored.collect(inMeadow(6), "berry");

    expect(state).toEqual(savedInProgress);
  });

  it("stands where a real v1 save stood", () => {
    const save = readJson("../save/testdata/v1/version2.json") as {
      progress: { session: unknown };
    };

    const restored = restoreSession(
      shippedQuests(),
      parseCatalog(readJson("../../../../assets/data/items.json")),
      save.progress.session,
    );

    expect(restored.questStatus("berry_pie")).toBe("active");
    expect(restored.questStatus("missing_hat")).toBe("done");
    expect(restored.itemCount("berry")).toBe(2);
    expect(restored.itemCount("cookie")).toBe(1);
    expect(restored.stickers()).toEqual(["hat_hero"]);
    expect(restored.inventory().hat()).toBe("grandmas_hat");
    // The save has null where v1 had no weapons.
    expect(restored.inventory().weapons()).toEqual([]);
    expect(
      [157, 158, 159, 160, 161].filter((id) =>
        restored.itemShown(inMeadow(id), ""),
      ),
    ).toEqual([157, 161]);
  });

  it("starts as a new game from a save without any of its fields", () => {
    expect(snapshotSession(restoreSession(quests, catalog, {}))).toEqual({
      quests: { quests: {} },
      inventory: { items: {}, stickers: [], companion: "", weapons: [] },
      picked: [],
    });
  });

  it("keeps a map item that is listed as picked twice once", () => {
    const berry = { map: "meadow", object: 3 };

    const restored = restoreSession(quests, catalog, {
      picked: [berry, berry],
    });

    expect(snapshotSession(restored).picked).toEqual([berry]);
  });
});

describe("a saved session that the game cannot hold", () => {
  it.each([
    {
      name: "a quest past its last step",
      state: {
        quests: { quests: { berry_pie: { status: "active", step: 2 } } },
      },
      reason: 'quest "berry_pie": step 2 outside its 2 steps',
    },
    {
      name: "picked items that are not a list",
      state: { picked: { map: "meadow", object: 3 } },
      reason: 'session: field "picked" is an object, want a list',
    },
    {
      name: "a picked item that is only an id",
      state: { picked: [3] },
      reason: 'session: field "picked[0]" is a number, want an object',
    },
    {
      name: "a picked item whose object id is text",
      state: { picked: [{ map: "meadow", object: "3" }] },
      reason: 'session: field "picked[0].object" is a string, want a number',
    },
    {
      name: "a picked item whose map is no name",
      state: { picked: [{ map: 1, object: 3 }] },
      reason: 'session: field "picked[0].map" is a number, want a string',
    },
    {
      name: "a list in place of the session",
      state: [],
      reason: "session: want an object, got a list",
    },
  ])("is refused with $name", ({ state, reason }) => {
    expect(() => restoreSession(quests, catalog, state)).toThrow(reason);
  });
});

/** Every quest of the game's data. */
function shippedQuests() {
  const folder = "../../../../assets/data/quests/";
  return readdirSync(new URL(folder, import.meta.url)).map((file) =>
    parseQuest(readJson(folder + file)),
  );
}

/** Reads a JSON file by its path from this test's folder. */
function readJson(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
}
