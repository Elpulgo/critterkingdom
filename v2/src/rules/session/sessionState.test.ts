import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest } from "../quest/definition";
import type { Change } from "../quest/log";
import { createSession, restoreSession } from "./session";
import type { ItemKey, PuzzleKey, Session } from "./session";

const catalog = parseCatalog(
  ["berry", "cookie", "grandmas_hat", "key"].map((id) => ({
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
    steps: [
      { type: "goto", target: "meadow" },
      { type: "collect", item: "grandmas_hat", count: 1 },
      { type: "talk", npc: "grandma_hedgehog" },
    ],
    reward: { sticker: "hat_hero", item: "cookie" },
  },
  {
    id: "firefly_light",
    steps: [
      { type: "talk", npc: "pip_mouse", companion: "firefly", time: "night" },
    ],
  },
].map(parseQuest);

const object = (map: string, objectId: number): ItemKey => ({ map, objectId });

/** The session's snapshot as a save gives it back. */
const saved = (session: Session): unknown =>
  JSON.parse(JSON.stringify(session.snapshot()));

const restore = (state: unknown) => restoreSession(quests, catalog, state);

/** The Missing Hat is done, and Berry Pie has 2 of its 5 berries. */
function gameInProgress(): Session {
  const session = createSession(quests, catalog);
  session.startQuest("missing_hat");
  session.startQuest("berry_pie");
  session.enterArea("meadow");
  session.collect(object("meadow", 9), "grandmas_hat");
  session.talkTo("grandma_hedgehog");
  session.collect(object("meadow", 12), "berry");
  session.collect(object("meadow", 3), "berry");
  return session;
}

/** What gameInProgress saves. */
const inProgress = {
  quests: {
    quests: {
      berry_pie: { status: "active", step: 0, count: 2 },
      missing_hat: { status: "done" },
    },
  },
  inventory: {
    items: { berry: 2, cookie: 1, grandmas_hat: 1 },
    stickers: ["hat_hero"],
    companion: "",
    weapons: null,
  },
  picked: [
    { map: "meadow", object: 3 },
    { map: "meadow", object: 9 },
    { map: "meadow", object: 12 },
  ],
};

/** What a new game saves. */
const newGame = {
  quests: { quests: {} },
  inventory: { items: {}, stickers: null, companion: "", weapons: null },
  picked: [],
};

describe("snapshot", () => {
  it("keeps v1's save shape, and later play does not change it", () => {
    const session = gameInProgress();
    const snapshot = session.snapshot();

    session.collect(object("meadow", 5), "berry");
    session.unlockSticker("pie_helper");
    session.grantWeapon("stick");

    expect(snapshot).toStrictEqual(inProgress);
  });

  it("lists the world by map and then by object, and leaves out what is empty", () => {
    const session = createSession(quests, catalog, { items: { key: 3 } });
    session.unlockSticker("frog");
    session.unlockSticker("bird");
    for (const door of [object("woods", 1), object("cave", 41)]) {
      session.unlockDoor(door);
    }
    for (const id of ["step_room", "gate"]) {
      session.solvePuzzle({ map: "woods", id });
    }
    session.solvePuzzle({ map: "cave", id: "torches" });
    for (const bramble of [
      object("woods", 4),
      object("thicket", 12),
      object("thicket", 7),
    ]) {
      session.cutBramble(bramble);
    }
    const walls = [
      object("village", 3),
      object("house", 12),
      object("house", 4),
    ];
    session.decorate(walls[0], "bird");
    session.decorate(walls[1], "frog");
    session.decorate(walls[2], "frog");

    const inventory = {
      items: { key: 1 },
      stickers: ["frog", "bird"],
      companion: "",
      weapons: null,
    };
    const world = {
      solved: [
        { map: "cave", id: "torches" },
        { map: "woods", id: "gate" },
        { map: "woods", id: "step_room" },
      ],
      opened: [
        { map: "cave", object: 41 },
        { map: "woods", object: 1 },
      ],
      cut: [
        { map: "thicket", object: 7 },
        { map: "thicket", object: 12 },
        { map: "woods", object: 4 },
      ],
    };
    expect(session.snapshot()).toStrictEqual({
      ...newGame,
      inventory,
      ...world,
      decor: [
        { map: "house", object: 4, sticker: "frog" },
        { map: "house", object: 12, sticker: "frog" },
        { map: "village", object: 3, sticker: "bird" },
      ],
    });

    walls.forEach((slot) => session.decorate(slot, ""));
    session.spend("key");
    expect(session.snapshot()).toStrictEqual({
      ...newGame,
      inventory: { ...inventory, items: {} },
      ...world,
    });
  });
});

describe("a session restored from its snapshot", () => {
  it("plays on from where it was saved", () => {
    const session = restore(saved(gameInProgress()));
    const changes: Change[] = [];
    session.onChange((change) => changes.push(change));

    expect(session.snapshot()).toStrictEqual(inProgress);
    expect(session.questStatus("missing_hat")).toBe("done");

    const picked = object("meadow", 3);
    expect(session.itemShown(picked, "berry_pie")).toBe(false);
    expect(() => session.collect(picked, "berry")).toThrow("already picked up");

    session.collect(object("meadow", 5), "berry");
    expect(session.itemCount("berry")).toBe(3);
    expect(changes).toEqual([
      { quest: "berry_pie", kind: "progressed", step: 0, count: 3, need: 5 },
    ]);
  });

  it("keeps the world as it was changed, with the key of an open door spent", () => {
    const door = object("cave", 41);
    const bramble = object("thicket", 7);
    const slot = object("house", 4);
    const puzzle: PuzzleKey = { map: "cave", id: "step_room" };
    const before = createSession(quests, catalog, { items: { key: 1 } });
    before.unlockDoor(door);
    before.solvePuzzle(puzzle);
    before.cutBramble(bramble);
    before.unlockSticker("frog");
    before.decorate(slot, "frog");

    const session = restore(saved(before));

    expect(session.itemCount("key")).toBe(0);
    expect(session.unlockDoor(door)).toBe(true);
    expect(session.unlockDoor(object("cave", 42))).toBe(false);
    expect(session.puzzleSolved(puzzle)).toBe(true);
    expect(session.brambleCut(bramble)).toBe(true);
    expect(session.brambleCut(object("thicket", 8))).toBe(false);
    expect(session.decoration(slot)).toBe("frog");
  });

  it("keeps the companion, the weapons in order and the worn hat", () => {
    const before = createSession(quests, catalog, {
      items: { grandmas_hat: 1 },
    });
    before.setSpecies(["firefly"]);
    before.befriend("firefly", [], "");
    before.setCompanion("firefly");
    before.grantWeapon("sturdy_stick");
    before.grantWeapon("stick");
    before.wearHat("grandmas_hat");

    const state = saved(before);
    expect(state).toStrictEqual({
      ...newGame,
      inventory: {
        items: { grandmas_hat: 1 },
        stickers: ["firefly"],
        companion: "firefly",
        weapons: ["sturdy_stick", "stick"],
        hat: "grandmas_hat",
      },
    });

    const session = restoreSession(quests, catalog, state, () => "night");
    expect(session.companion()).toBe("firefly");
    expect(session.weapons()).toEqual(["sturdy_stick", "stick"]);
    expect(session.hat()).toBe("grandmas_hat");

    session.startQuest("firefly_light");
    session.talkTo("pip_mouse");
    expect(session.questStatus("firefly_light")).toBe("done");
  });
});

describe("the chosen weapon", () => {
  it.each(["stick", "sturdy_stick"])(
    "is still the %s after a save, over a newer weapon",
    (chosen) => {
      const before = createSession(quests, catalog);
      before.grantWeapon("sturdy_stick");
      before.grantWeapon("sparkle_wand");
      before.equip(chosen);

      const state = saved(before);
      expect(state).toMatchObject({
        inventory: {
          weapons: ["sturdy_stick", "sparkle_wand"],
          weapon: chosen,
        },
      });

      expect(restore(state).inventory().chosenWeapon()).toBe(chosen);
    },
  );

  it("is left out of the save while none is chosen", () => {
    const before = createSession(quests, catalog);
    before.grantWeapon("sturdy_stick");

    const state = saved(before);
    expect(state).toStrictEqual({
      ...newGame,
      inventory: { ...newGame.inventory, weapons: ["sturdy_stick"] },
    });
    expect(restore(state).inventory().chosenWeapon()).toBeUndefined();
  });
});

describe("restoreSession", () => {
  it("restores a save of v1 with the shipped quests and items", () => {
    const assets = new URL("../../../../assets/data/", import.meta.url);
    const json = (file: URL) => JSON.parse(readFileSync(file, "utf8"));
    const questFolder = new URL("quests/", assets);
    const { session: state } = json(
      new URL("../save/testdata/v1/version2.json", import.meta.url),
    ).progress;

    const session = restoreSession(
      readdirSync(questFolder).map((name) =>
        parseQuest(json(new URL(name, questFolder))),
      ),
      parseCatalog(json(new URL("items.json", assets))),
      state,
    );

    // v1 leaves out the step of a quest that is on its first one.
    const { berry_pie, missing_hat } = state.quests.quests;
    expect(session.snapshot()).toStrictEqual({
      ...state,
      quests: { quests: { berry_pie: { ...berry_pie, step: 0 }, missing_hat } },
    });
    expect(session.hat()).toBe("grandmas_hat");
    expect(session.companion()).toBeUndefined();
  });

  it.each([
    {
      name: "without the lists",
      state: {
        quests: { quests: {} },
        inventory: { items: {}, companion: "" },
      },
    },
    {
      name: "with null for the lists",
      state: {
        ...newGame,
        picked: null,
        solved: null,
        opened: null,
        cut: null,
        decor: null,
      },
    },
  ])("reads a save $name as one with nothing in them", ({ state }) => {
    expect(restore(state).snapshot()).toStrictEqual(newGame);
  });

  it("keeps what is listed twice once, and the last sticker of a wall slot", () => {
    const berry = { map: "meadow", object: 3 };
    const puzzle = { map: "cave", id: "step_room" };
    const slot = { map: "house", object: 4 };
    const emptied = { map: "house", object: 7 };

    const session = restore({
      ...newGame,
      inventory: {
        items: { berry: 0, cookie: 1 },
        stickers: ["frog", "bird", "frog"],
        companion: "",
        weapons: ["stick", "sturdy_stick", "stick"],
      },
      picked: [berry, berry],
      solved: [puzzle, puzzle],
      opened: [berry, berry],
      cut: [berry, berry],
      decor: [
        { ...slot, sticker: "frog" },
        { ...emptied, sticker: "frog" },
        { ...slot, sticker: "bird" },
        { ...emptied, sticker: "" },
      ],
    });

    expect(session.snapshot()).toStrictEqual({
      ...newGame,
      inventory: {
        items: { cookie: 1 },
        stickers: ["frog", "bird"],
        companion: "",
        weapons: ["stick", "sturdy_stick"],
      },
      picked: [berry],
      solved: [puzzle],
      opened: [berry],
      cut: [berry],
      decor: [{ ...slot, sticker: "bird" }],
    });
  });

  it.each([
    {
      name: "a step past the quest's last",
      state: {
        quests: { quests: { berry_pie: { status: "active", step: 2 } } },
      },
      reason: 'quest "berry_pie": step 2 outside its 2 steps',
    },
    {
      name: "an item the catalog does not know",
      state: { inventory: { items: { berry: 1, acorn: 1 } } },
      reason: 'held item "acorn": unknown item',
    },
    {
      name: "a negative item count",
      state: { inventory: { items: { berry: -1 } } },
      reason: 'held item "berry": negative count -1',
    },
    {
      name: "a worn item that is no hat",
      state: { inventory: { items: { berry: 1 }, hat: "berry" } },
      reason: 'hat "berry": not a hat',
    },
    {
      name: "a worn hat that is not held",
      state: { inventory: { items: { grandmas_hat: 0 }, hat: "grandmas_hat" } },
      reason: 'hat "grandmas_hat": not held',
    },
    {
      name: "a chosen weapon that is not owned",
      state: {
        inventory: { weapons: ["sturdy_stick"], weapon: "sparkle_wand" },
      },
      reason: 'equip "sparkle_wand": not owned',
    },
    {
      name: "a map item without a whole object id",
      state: { picked: [{ map: "meadow", object: "3" }] },
      reason: 'session: field "picked[0].object" is a string, want a number',
    },
  ])("refuses a save with $name", ({ state, reason }) => {
    expect(() => restore(state)).toThrow(reason);
  });
});
