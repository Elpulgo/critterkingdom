import { describe, expect, it } from "vitest";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest } from "../quest/definition";
import type { Change } from "../quest/log";
import { createSession } from "./session";
import type { ItemKey } from "./session";
import type { InitialTalkState } from "./talkState";

const catalog = parseCatalog(
  ["berry", "cookie", "grandmas_hat", "glow_seed"].map((id) => ({
    id,
    name: { en: id, sv: id },
    icon: id,
  })),
);

const berryPie = {
  id: "berry_pie",
  steps: [
    { type: "collect", item: "berry", count: 5 },
    { type: "talk", npc: "baker_badger" },
  ],
};

/** Ends with its one hat, so picking that up finishes it. */
const missingHat = {
  id: "missing_hat",
  steps: [{ type: "collect", item: "grandmas_hat", count: 1 }],
  reward: { sticker: "hat_hero", item: "cookie" },
};

const sleepyTree = {
  id: "sleepy_tree",
  main: true,
  steps: [
    { type: "collect", item: "glow_seed", count: 4, count_held: true },
    { type: "talk", npc: "mayor_owl" },
  ],
};

/** A session over one quest, and the changes its listener has heard. */
function play(quest: object, initial?: InitialTalkState) {
  const session = createSession([parseQuest(quest)], catalog, initial);
  const changes: Change[] = [];
  session.onChange((change) => changes.push(change));
  return { session, changes };
}

const inMeadow = (objectId: number): ItemKey => ({ map: "meadow", objectId });

describe("collect", () => {
  it("counts each map item once towards the active collect step", () => {
    const { session, changes } = play(berryPie);
    session.startQuest("berry_pie");

    // The same object id on another map is another item.
    for (const key of [
      inMeadow(12),
      inMeadow(3),
      { map: "forest", objectId: 3 },
      inMeadow(5),
      { map: "forest", objectId: 2 },
    ]) {
      session.collect(key, "berry");
    }

    const quest = "berry_pie";
    expect(changes).toEqual([
      { quest, kind: "progressed", step: 0, count: 1, need: 5 },
      { quest, kind: "progressed", step: 0, count: 2, need: 5 },
      { quest, kind: "progressed", step: 0, count: 3, need: 5 },
      { quest, kind: "progressed", step: 0, count: 4, need: 5 },
      { quest, kind: "step_advanced", step: 1, count: 0, need: 1 },
    ]);
    expect(session.itemCount("berry")).toBe(5);
  });

  it.each([
    {
      name: "a map item picked before",
      key: inMeadow(3),
      item: "berry",
      reason: 'item "berry" from map "meadow" object 3: already picked up',
      shown: false,
    },
    {
      name: "an item the catalog does not know",
      key: inMeadow(4),
      item: "acorn",
      reason: 'item "acorn" from map "meadow" object 4: unknown item',
      shown: true,
    },
  ])("refuses $name and changes nothing", ({ key, item, reason, shown }) => {
    const { session, changes } = play(berryPie);
    session.startQuest("berry_pie");
    session.collect(inMeadow(3), "berry");
    changes.length = 0;

    expect(() => session.collect(key, item)).toThrow(reason);

    expect(changes).toEqual([]);
    expect(session.itemCount("berry")).toBe(1);
    expect(session.itemCount("acorn")).toBe(0);
    expect(session.itemShown(key, "")).toBe(shown);
  });
});

describe("itemShown", () => {
  it("shows a quest's item only while the quest is active and until it is picked", () => {
    const { session } = play(missingHat);
    const hat = inMeadow(9);
    // Never picked, so only the quest can hide the spare; free has no quest.
    const spare = inMeadow(10);
    const free = inMeadow(11);
    const shown = () => ({
      hat: session.itemShown(hat, "missing_hat"),
      spare: session.itemShown(spare, "missing_hat"),
      free: session.itemShown(free, ""),
    });
    expect(shown()).toEqual({ hat: false, spare: false, free: true });

    session.startQuest("missing_hat");
    expect(shown()).toEqual({ hat: true, spare: true, free: true });

    session.collect(hat, "grandmas_hat");
    expect(session.questStatus("missing_hat")).toBe("done");
    expect(shown()).toEqual({ hat: false, spare: false, free: true });
  });

  it("hides a picked item while its quest is still active", () => {
    const { session } = play(berryPie);
    session.startQuest("berry_pie");

    session.collect(inMeadow(3), "berry");

    expect(session.itemShown(inMeadow(3), "berry_pie")).toBe(false);
    expect(session.itemShown(inMeadow(4), "berry_pie")).toBe(true);
  });
});

describe("a finished quest", () => {
  it("gives its item and sticker once, before the listeners hear of it", () => {
    const { session } = play(missingHat);
    const seen: unknown[] = [];
    session.onChange(({ kind }) =>
      seen.push({
        kind,
        cookies: session.itemCount("cookie"),
        stickers: session.stickers(),
      }),
    );
    session.startQuest("missing_hat");

    session.collect(inMeadow(9), "grandmas_hat");
    session.collect(inMeadow(10), "grandmas_hat");

    expect(seen).toEqual([
      { kind: "completed", cookies: 1, stickers: ["hat_hero"] },
    ]);
    expect(session.itemCount("cookie")).toBe(1);
    expect(session.stickers()).toEqual(["hat_hero"]);
  });

  it("still gives its sticker when the catalog does not know its item", () => {
    const reward = { sticker: "hat_hero", item: "acorn" };
    const { session, changes } = play({ ...missingHat, reward });
    session.startQuest("missing_hat");

    session.collect(inMeadow(9), "grandmas_hat");

    expect(changes.map(({ kind }) => kind)).toEqual(["completed"]);
    expect(session.stickers()).toEqual(["hat_hero"]);
    expect(session.itemCount("acorn")).toBe(0);
  });
});

describe("startQuest", () => {
  it("starts a quest that counts held items with those counted", () => {
    const { session, changes } = play(sleepyTree, { items: { glow_seed: 3 } });

    session.startQuest("sleepy_tree");

    const quest = "sleepy_tree";
    expect(changes).toEqual([
      { quest, kind: "progressed", step: 0, count: 3, need: 4 },
    ]);

    session.collect(inMeadow(1), "glow_seed");

    expect(session.questStep("sleepy_tree")).toBe(1);
    expect(session.itemCount("glow_seed")).toBe(4);
  });
});
