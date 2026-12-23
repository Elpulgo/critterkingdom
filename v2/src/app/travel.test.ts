import { expect, it } from "vitest";
import { Vec } from "../rules/geom/geom";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { createTravel, type LoadedMap } from "./travel";

const TICK = 1 / 60;

/**
 * A map of 6 by 6 cells with the spawn "door" at (3, 4) and a warp over the cell
 * at (1, 1), or over warpCell.
 */
function room(
  music: string,
  targetMap: string,
  { targetSpawn = "door", warpCell = [1, 1] } = {},
): GameMap {
  const text = (name: string, value: string) => ({
    name,
    type: "string",
    value,
  });
  return parseMap({
    orientation: "orthogonal",
    width: 6,
    height: 6,
    tilewidth: 128,
    tileheight: 128,
    properties: [text("music", music)],
    tilesets: [],
    layers: [
      {
        name: "objects",
        type: "objectgroup",
        objects: [
          { id: 1, name: "door", type: "player_spawn", x: 384, y: 512 },
          {
            id: 2,
            type: "warp",
            x: warpCell[0] * 128,
            y: warpCell[1] * 128,
            width: 128,
            height: 128,
            properties: [
              text("target_map", targetMap),
              text("target_spawn", targetSpawn),
            ],
          },
        ],
      },
    ],
  });
}

const IN_WARP = new Vec(1.5, 1.5);
const DOOR = new Vec(3, 4);

/**
 * Travel from the given map. Its maps load only when the test says so, and the
 * music hook writes down the tracks, in place of the browser's audio.
 */
function startTravel(first: GameMap, feet: Vec) {
  const at = { map: first, feet };
  const entered: { mapName: string; spawn: Vec; opacity: number }[] = [];
  const arrivals: string[] = [];
  const tracks: string[] = [];
  const errors: string[] = [];
  const loads: {
    mapName: string;
    resolve: (loaded: LoadedMap) => void;
    reject: (error: Error) => void;
  }[] = [];
  const travel = createTravel<LoadedMap>({
    load: (mapName) =>
      new Promise((resolve, reject) => {
        loads.push({ mapName, resolve, reject });
      }),
    enter({ map }, mapName, spawn) {
      entered.push({ mapName, spawn, opacity: travel.opacity() });
      Object.assign(at, { map, feet: spawn });
    },
    onArrived: (mapName) => arrivals.push(mapName),
    setMusic: (track) => tracks.push(track),
    onError: ({ message }) => errors.push(message),
  });
  return {
    travel,
    at,
    entered,
    arrivals,
    tracks,
    errors,
    loads,
    /** Runs ticks, and lets what was loaded before each of them through. */
    async run(ticks: number) {
      for (let i = 0; i < ticks; i++) {
        await new Promise(setImmediate);
        travel.update(TICK, at.map, at.feet);
      }
      await new Promise(setImmediate);
    },
  };
}

it("keeps the critter leaving under a covered picture until the next map is loaded, however long that takes", async () => {
  const game = startTravel(room("", "cave"), DOOR);
  await game.run(5);
  expect(game.travel.underWay()).toBe(false);
  expect(game.loads).toEqual([]);

  game.at.feet = IN_WARP;
  for (let tick = 0; tick < 300; tick++) {
    await game.run(1);
    expect(game.travel.underWay()).toBe(true);
  }
  expect(game.loads.map(({ mapName }) => mapName)).toEqual(["cave"]);
  expect(game.travel.opacity()).toBe(1);
  expect(game.entered).toEqual([]);
  expect(game.arrivals).toEqual([]);

  game.loads[0].resolve({ map: room("", "first") });
  await game.run(1);
  expect(game.travel.underWay()).toBe(false);
  expect(game.entered).toEqual([{ mapName: "cave", spawn: DOOR, opacity: 1 }]);
  expect(game.arrivals).toEqual(["cave"]);
});

it("covers the picture before it enters a map that loads at once", async () => {
  const game = startTravel(room("", "cave"), IN_WARP);
  await game.run(1);
  game.loads[0].resolve({ map: room("", "first") });

  // The picture fades out in 12 ticks.
  await game.run(10);
  expect(game.entered).toEqual([]);
  expect(game.travel.underWay()).toBe(true);
  await game.run(1);
  expect(game.entered).toEqual([{ mapName: "cave", spawn: DOOR, opacity: 1 }]);
});

it("leaves the critter on the arrival spawn, also where the map it left had its warp", async () => {
  const warpAtDoor = room("", "cave", { warpCell: [3, 4] });
  const game = startTravel(warpAtDoor, DOOR);
  await game.run(1);
  game.loads[0].resolve({ map: room("", "first") });

  await game.run(120);

  expect(game.loads).toHaveLength(1);
  expect(game.arrivals).toEqual(["cave"]);
  expect(game.travel.underWay()).toBe(false);
  expect(game.travel.opacity()).toBe(0);
});

it("plays the track of the first map and then of each map entered", async () => {
  const game = startTravel(room("village", "cave"), DOOR);
  await game.run(3);
  expect(game.tracks).toEqual(["village"]);

  game.at.feet = IN_WARP;
  await game.run(20);
  expect(game.tracks).toEqual(["village"]);
  game.loads[0].resolve({ map: room("cave_drips", "attic") });
  await game.run(20);
  expect(game.tracks).toEqual(["village", "cave_drips"]);

  game.at.feet = IN_WARP;
  await game.run(20);
  expect(game.arrivals).toEqual(["cave"]);
  game.loads[1].resolve({ map: room("", "cave") });
  await game.run(20);
  expect(game.tracks).toEqual(["village", "cave_drips", ""]);
  expect(game.arrivals).toEqual(["cave", "attic"]);
});

it.each([
  {
    problem: "cannot be loaded",
    settle: ({ reject }: { reject: (error: Error) => void }) =>
      reject(new Error("no network")),
    message: 'warp to map "cave": no network',
  },
  {
    problem: "lacks the spawn",
    settle: ({ resolve }: { resolve: (loaded: LoadedMap) => void }) =>
      resolve({ map: room("", "first") }),
    message: 'warp to map "cave": no player_spawn named "cellar"',
  },
])(
  "reports a map that $problem once instead of entering it",
  async ({ settle, message }) => {
    const first = room("", "cave", { targetSpawn: "cellar" });
    const game = startTravel(first, IN_WARP);
    await game.run(1);
    settle(game.loads[0]);

    await game.run(60);

    expect(game.errors).toEqual([message]);
    expect(game.loads).toHaveLength(1);
    expect(game.entered).toEqual([]);
    expect(game.arrivals).toEqual([]);
  },
);
