import { describe, expect, it } from "vitest";
import type { TimeOfDay } from "../critter/species";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest } from "../quest/definition";
import type { Change } from "../quest/log";
import { createSession } from "./session";
import type { ItemKey } from "./session";
import type { InitialTalkState } from "./talkState";

const catalog = parseCatalog(
  ["berry", "cookie", "grandmas_hat", "glow_seed", "plank"].map((id) => ({
    id,
    name: { en: id, sv: id },
    icon: id,
    hat: id === "grandmas_hat",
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

const fixBridge = {
  id: "fix_bridge",
  steps: [
    { type: "collect", item: "plank", count: 3 },
    { type: "deliver", item: "plank", count: 3, npc: "beaver_woodcutter" },
  ],
};

const fireflyLight = {
  id: "firefly_light",
  steps: [
    { type: "talk", npc: "pip_mouse", companion: "firefly", time: "night" },
  ],
};

/** A session over the quests, and the changes its listener has heard. */
function play(
  quests: object | object[],
  initial?: InitialTalkState,
  timeOfDay?: () => TimeOfDay,
) {
  const session = createSession(
    [quests].flat().map(parseQuest),
    catalog,
    initial,
    timeOfDay,
  );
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

describe("collectDrop", () => {
  it("counts a drop like a pickup, without a map item being picked", () => {
    const { session, changes } = play(berryPie);
    session.startQuest("berry_pie");

    session.collectDrop("berry");
    session.collectDrop("berry");

    const quest = "berry_pie";
    expect(changes).toEqual([
      { quest, kind: "progressed", step: 0, count: 1, need: 5 },
      { quest, kind: "progressed", step: 0, count: 2, need: 5 },
    ]);
    expect(session.itemCount("berry")).toBe(2);
    // Every berry of the map is still there to pick up.
    session.collect(inMeadow(3), "berry");
    expect(session.itemCount("berry")).toBe(3);
  });

  it("refuses an item the catalog does not know and changes nothing", () => {
    const { session, changes } = play({
      id: "nut_cake",
      steps: [{ type: "collect", item: "acorn", count: 2 }],
    });
    session.startQuest("nut_cake");

    expect(() => session.collectDrop("acorn")).toThrow(
      expect.objectContaining({ code: "unknown-item" }),
    );

    expect(changes).toEqual([]);
    expect(session.itemCount("acorn")).toBe(0);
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

describe("talkTo", () => {
  it("hands over what the villager waits for and finishes the step", () => {
    const { session } = play(fixBridge);
    session.startQuest("fix_bridge");
    // The first three finish the collect step; the fourth is a spare.
    for (const objectId of [1, 2, 3, 4]) {
      session.collect(inMeadow(objectId), "plank");
    }

    session.talkTo("beaver_woodcutter");

    expect(session.questStatus("fix_bridge")).toBe("done");
    expect(session.itemCount("plank")).toBe(1);
  });

  it.each([
    {
      name: "the player holds too few",
      step: 1,
      planks: 2,
      npc: "beaver_woodcutter",
    },
    {
      name: "another villager is waiting for it",
      step: 1,
      planks: 3,
      npc: "grandma_hedgehog",
    },
    {
      name: "the quest is not on its deliver step yet",
      step: 0,
      planks: 3,
      npc: "beaver_woodcutter",
    },
  ])("hands over nothing when $name", ({ step, planks, npc }) => {
    const { session, changes } = play(fixBridge, {
      quests: { fix_bridge: { status: "active", step } },
      items: { plank: planks },
    });

    session.talkTo(npc);

    expect(changes).toEqual([]);
    expect(session.itemCount("plank")).toBe(planks);
    expect(session.questStep("fix_bridge")).toBe(step);
  });

  it("makes every delivery it can, quest by quest, before the talk counts", () => {
    const npc = "beaver_woodcutter";
    const deliver = (item: string, count: number) => ({
      type: "deliver",
      item,
      count,
      npc,
    });
    const active = { status: "active" } as const;
    const { session, changes } = play(
      [
        { id: "snack", steps: [deliver("berry", 5)] },
        { id: "roof", steps: [deliver("plank", 3), { type: "talk", npc }] },
        { id: "lamp", main: true, steps: [deliver("glow_seed", 1)] },
      ],
      {
        quests: { snack: active, roof: active, lamp: active },
        items: { berry: 4, plank: 3, glow_seed: 1 },
      },
    );

    session.talkTo(npc);

    expect(
      changes.map(({ quest, kind, step }) => ({ quest, kind, step })),
    ).toEqual([
      { quest: "roof", kind: "step_advanced", step: 1 },
      { quest: "lamp", kind: "completed", step: 0 },
      { quest: "roof", kind: "completed", step: 1 },
    ]);
    expect(session.itemCount("berry")).toBe(4);
  });

  it.each([
    {
      name: "counts at night",
      timeOfDay: () => "night" as const,
      status: "done",
    },
    {
      name: "does not count when the time of day is not known",
      timeOfDay: undefined,
      status: "active",
    },
  ])(
    "a talk with the firefly along, for a step that needs it at night, $name",
    ({ timeOfDay, status }) => {
      const { session } = play(
        fireflyLight,
        { companion: "firefly" },
        timeOfDay,
      );
      session.startQuest("firefly_light");

      session.talkTo("pip_mouse");

      expect(session.questStatus("firefly_light")).toBe(status);
    },
  );
});

describe("enterArea", () => {
  it("moves a quest on when the player enters the area it leads to", () => {
    const { session, changes } = play({
      id: "missing_hat",
      steps: [
        { type: "goto", target: "meadow" },
        { type: "talk", npc: "grandma_hedgehog" },
      ],
    });
    session.startQuest("missing_hat");

    session.enterArea("village");
    expect(changes).toEqual([]);

    session.enterArea("meadow");
    expect(session.questStep("missing_hat")).toBe(1);
  });
});

describe("onSavePoint", () => {
  /** A session, and the save points it told of since they were last asked for. */
  function playCounting(...args: Parameters<typeof play>) {
    const { session } = play(...args);
    let told = 0;
    session.onSavePoint(() => told++);
    const savePoints = () => {
      const since = told;
      told = 0;
      return since;
    };
    return { session, savePoints };
  }

  it("tells of a map pickup but not of a drop or a refused pickup", () => {
    const { session, savePoints } = playCounting([]);

    session.collect(inMeadow(3), "berry");
    expect(savePoints()).toBe(1);

    session.collectDrop("berry");
    expect(() => session.collect(inMeadow(3), "berry")).toThrow();
    expect(savePoints()).toBe(0);
  });

  it("tells of every quest that starts or moves, and not of a talk that moves none", () => {
    const { session, savePoints } = playCounting([
      { id: "walk", steps: [{ type: "goto", target: "meadow" }] },
      { id: "visit", steps: [{ type: "goto", target: "meadow" }] },
    ]);

    session.startQuest("walk");
    expect(savePoints()).toBe(1);
    session.startQuest("visit");
    expect(savePoints()).toBe(1);

    session.talkTo("mayor_owl");
    expect(savePoints()).toBe(0);

    session.enterArea("meadow");
    expect(savePoints()).toBe(2);
  });

  it("tells of a finished quest once its reward is held", () => {
    const { session } = play(missingHat);
    session.startQuest("missing_hat");
    const cookies: number[] = [];
    session.onSavePoint(() => cookies.push(session.itemCount("cookie")));

    session.collect(inMeadow(9), "grandmas_hat");

    // One for the quest and one for the pickup.
    expect(cookies).toEqual([1, 1]);
  });

  it("tells of a hat put on or taken off, and not when nothing changes", () => {
    const { session, savePoints } = playCounting([], {
      items: { grandmas_hat: 1, berry: 1 },
    });

    session.wearHat("grandmas_hat");
    expect(session.inventory().hat()).toBe("grandmas_hat");
    expect(savePoints()).toBe(1);

    session.wearHat("grandmas_hat");
    expect(() => session.wearHat("berry")).toThrow(
      expect.objectContaining({ code: "not-a-hat" }),
    );
    expect(session.inventory().hat()).toBe("grandmas_hat");
    expect(savePoints()).toBe(0);

    session.takeOffHat();
    expect(session.inventory().hat()).toBeUndefined();
    expect(savePoints()).toBe(1);

    session.takeOffHat();
    expect(savePoints()).toBe(0);
  });

  it("tells of a weapon equipped, and not when nothing changes", () => {
    const { session, savePoints } = playCounting([]);

    session.equip("stick");
    expect(session.inventory().chosenWeapon()).toBe("stick");
    expect(savePoints()).toBe(1);

    session.equip("stick");
    expect(() => session.equip("sparkle_wand")).toThrow(
      expect.objectContaining({ code: "not-owned" }),
    );
    expect(session.inventory().chosenWeapon()).toBe("stick");
    expect(savePoints()).toBe(0);
  });
});
