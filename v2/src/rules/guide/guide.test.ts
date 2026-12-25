import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Npc } from "../entity/npc";
import { Rect, Vec } from "../geom/geom";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest, type Step } from "../quest/definition";
import { createSession, type Session } from "../session/session";
import { type GameMap, parseMap } from "../world/tilemap";
import { type AtlasMap, createAtlas, type Here } from "./guide";

const assets = new URL("../../../../assets/", import.meta.url);

/** Reads one of the game's own files, such as "data/items.json". */
function shipped(name: string): unknown {
  return JSON.parse(readFileSync(new URL(name, assets), "utf8"));
}

const shippedMaps = new Map<string, GameMap>(
  readdirSync(new URL("maps/", assets))
    .filter((file) => file.endsWith(".tmj"))
    .sort()
    .map((file) => [
      file.replace(".tmj", ""),
      parseMap(shipped(`maps/${file}`)),
    ]),
);

const atlas = createAtlas(
  [...shippedMaps].map(([name, { npcs, items, warps }]) => ({
    name,
    npcs,
    items,
    warps,
  })),
);

const quests = ["berry_pie", "fix_bridge", "missing_hat"].map((id) =>
  parseQuest(shipped(`data/quests/${id}.json`)),
);

/** A playthrough of the shipped quests with this one started. */
function sessionWith(quest: string): Session {
  const session = createSession(
    quests,
    parseCatalog(shipped("data/items.json")),
  );
  session.startQuest(quest);
  return session;
}

/** Asks the session, as the game does, whether an item lies on a map now. */
function shownBy(session: Session): Here["itemShown"] {
  return (map, { objectId, quest }) =>
    session.itemShown({ map, objectId }, quest);
}

function shippedStep(quest: string, index: number): Step {
  const step = quests.find(({ id }) => id === quest)?.steps[index];
  if (!step) {
    throw new Error(`quest ${quest} has no step ${index}`);
  }
  return step;
}

/** A step as a quest file writes it. */
function stepOf(json: object): Step {
  return parseQuest({ id: "probe", steps: [json] }).steps[0];
}

const houseDoor = new Vec(5.5, 9.5);
const villageToMeadow = new Vec(38.5, 16);
const meadowToVillage = new Vec(1.5, 16);
const badgerSpawn = new Vec(22.5, 14.5);

describe("the target of a step of a shipped quest", () => {
  it.each<{
    name: string;
    quest: string;
    step: number;
    map: string;
    player: Vec;
    /** The object ids of the meadow's berries that are already picked up. */
    picked?: number[];
    want: Vec;
  }>([
    {
      name: "going to the meadow from the house takes the house door",
      quest: "missing_hat",
      step: 0,
      map: "house",
      player: new Vec(5.5, 7.5),
      want: houseDoor,
    },
    {
      name: "going to the meadow from the village takes the meadow warp",
      quest: "missing_hat",
      step: 0,
      map: "village",
      player: new Vec(20.5, 19.5),
      want: villageToMeadow,
    },
    {
      name: "the hat lies on the meadow",
      quest: "missing_hat",
      step: 1,
      map: "meadow",
      player: new Vec(3.5, 16),
      want: new Vec(9.5, 12.5),
    },
    {
      name: "the hat is reached from the village by the meadow warp",
      quest: "missing_hat",
      step: 1,
      map: "village",
      player: new Vec(20.5, 19.5),
      want: villageToMeadow,
    },
    {
      name: "the nearest berry is picked",
      quest: "berry_pie",
      step: 0,
      map: "meadow",
      player: new Vec(23.125, 21.25),
      want: new Vec(23, 21.5),
    },
    {
      // Berry 159 is the nearest. After it come berry 160, about 1.98 away, and
      // berry 162, about 2.07 away.
      name: "a picked berry is skipped for the next nearest",
      quest: "berry_pie",
      step: 0,
      map: "meadow",
      player: new Vec(20.625, 18.625),
      picked: [159],
      want: new Vec(22.5, 18),
    },
    {
      name: "the badger is reached from the meadow by the village warp",
      quest: "berry_pie",
      step: 1,
      map: "meadow",
      player: new Vec(3.5, 16),
      want: meadowToVillage,
    },
    {
      name: "the planks are delivered where the Beaver starts, when nobody knows where it is now",
      quest: "fix_bridge",
      step: 1,
      map: "meadow",
      player: new Vec(3.5, 16),
      want: new Vec(34.5, 3.5),
    },
  ])("$name", ({ quest, step, map, player, picked = [], want }) => {
    const session = sessionWith(quest);
    for (const objectId of picked) {
      session.collect({ map: "meadow", objectId }, "berry");
    }

    expect(
      atlas.target(shippedStep(quest, step), {
        map,
        player,
        itemShown: shownBy(session),
      }),
    ).toEqual(want);
  });

  it("is where the villager to talk to has wandered", () => {
    const spawn = shippedMaps
      .get("village")
      ?.npcs.find(({ id }) => id === "baker_badger");
    if (!spawn) {
      throw new Error("the badger is not in the village");
    }
    const badger = new Npc(spawn.id, spawn.pos, spawn.area, () => 0.9);
    const player = new Vec(3.5, 16);
    const target = () =>
      atlas.target(shippedStep("berry_pie", 1), {
        map: "village",
        player,
        npcPos: (id) => (id === badger.id ? badger.pos : undefined),
        itemShown: () => false,
      });
    expect(target()).toEqual(badgerSpawn);

    for (let ticks = 0; ticks < 600; ticks++) {
      badger.update(1 / 60, player);
    }

    expect(badger.pos).not.toEqual(badgerSpawn);
    expect(target()).toEqual(badger.pos);
  });
});

describe("a goal on other maps", () => {
  /** A warp of one by one, with its middle at (x, 0.5). */
  const warpTo = (targetMap: string, x: number) => ({
    rect: new Rect(new Vec(x - 0.5, 0), new Vec(x + 0.5, 1)),
    targetMap,
    targetSpawn: "start",
  });
  const mapWithBerry = (
    name: string,
    warps: AtlasMap["warps"] = [],
  ): AtlasMap => ({
    name,
    npcs: [],
    items: [{ objectId: 1, itemId: "berry", quest: "", pos: new Vec(9, 9) }],
    warps,
  });
  const toLane = new Vec(1, 0.5);
  const toForest = new Vec(3, 0.5);
  /** The cave is two warps from the town, by the lane and by the forest. */
  const crossroads = createAtlas([
    {
      name: "town",
      npcs: [],
      items: [],
      warps: [warpTo("lane", 1), warpTo("forest", 3)],
    },
    mapWithBerry("cave"),
    mapWithBerry("forest", [warpTo("cave", 5)]),
    mapWithBerry("lane", [warpTo("forest", 5), warpTo("cave", 7)]),
  ]);

  it.each([
    {
      name: "is reached by the shortest path",
      berriesOn: ["forest"],
      want: toForest,
    },
    {
      name: "is reached by the earlier warp when two paths are as short",
      berriesOn: ["cave"],
      want: toLane,
    },
    {
      name: "is the one on the nearest map",
      berriesOn: ["cave", "forest"],
      want: toForest,
    },
    {
      name: "is the one on the map given first when two are as near",
      berriesOn: ["forest", "lane"],
      want: toForest,
    },
  ])("$name", ({ berriesOn, want }) => {
    expect(
      crossroads.target(stepOf({ type: "collect", item: "berry" }), {
        map: "town",
        player: new Vec(0, 0),
        itemShown: (map) => berriesOn.includes(map),
      }),
    ).toEqual(want);
  });
});

it("a goal two maps away leads to the first warp of the shortest way, not to an earlier warp of a longer one", () => {
  const map = (name: string, ...ways: [targetMap: string, x: number][]) => ({
    name,
    npcs: [],
    items: [],
    warps: ways.map(([targetMap, x]) => ({
      rect: new Rect(new Vec(x, 0), new Vec(x + 1, 1)),
      targetMap,
      targetSpawn: "start",
    })),
  });
  // Over the hill and the lake it is three warps to the cave.
  const detour = createAtlas([
    map("town", ["hill", 2], ["forest", 6]),
    map("hill", ["lake", 0]),
    map("lake", ["cave", 0]),
    map("forest", ["cave", 0]),
    map("cave"),
  ]);

  expect(
    detour.target(stepOf({ type: "goto", target: "cave" }), {
      map: "town",
      player: new Vec(0, 0),
      itemShown: () => false,
    }),
  ).toEqual(new Vec(6.5, 0.5));
});

describe("no target", () => {
  it.each([
    {
      name: "to go to the map already reached",
      step: { type: "goto", target: "meadow" },
      map: "meadow",
    },
    {
      name: "to go to a map no warp leads to",
      step: { type: "goto", target: "testroom" },
      map: "village",
    },
    {
      name: "to go away from a map no warp leads out of",
      step: { type: "goto", target: "village" },
      map: "testroom",
    },
    {
      name: "to talk to a villager on no map",
      step: { type: "talk", npc: "nobody" },
      map: "village",
    },
    {
      name: "to collect an item shown nowhere",
      step: { type: "collect", item: "berry", count: 5 },
      map: "meadow",
    },
    {
      name: "to befriend a critter",
      step: { type: "befriend", critter: "bunny" },
      map: "meadow",
    },
    {
      name: "to find a hidden thing",
      step: { type: "find", target: "acorn" },
      map: "meadow",
    },
    {
      name: "to solve a puzzle",
      step: { type: "puzzle", room: "cave" },
      map: "meadow",
    },
    {
      name: "to calm grumpies",
      step: { type: "defeat", enemy: "slime", count: 1 },
      map: "meadow",
    },
    {
      name: "to clear a room",
      step: { type: "clear", room: "cave" },
      map: "meadow",
    },
  ])("$name", ({ step, map }) => {
    // Berry Pie is not started, so its berries are not shown.
    const session = sessionWith("missing_hat");

    expect(
      atlas.target(stepOf(step), {
        map,
        player: new Vec(3.5, 16),
        itemShown: shownBy(session),
      }),
    ).toBeUndefined();
  });
});
