import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cellRange, cellsRect } from "../../src/rules/world/collision.ts";
import { findPath } from "../../src/rules/world/path.ts";
import type { Warp } from "../../src/rules/world/markers.ts";
import { isSolidPiece } from "../../src/rules/world/puzzle.ts";
import { standingCell } from "../../src/rules/world/route.ts";
import type { GameMap } from "../../src/rules/world/tilemap.ts";
import { listFiles } from "../assets/assetList.ts";
import { lint } from "./lint.ts";
import { readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

/**
 * Whether the critter can walk from a spawn of the map to the warp. Doors, pots
 * and blocks are in the way; gates, brambles and shallow water only while the
 * ways are closed.
 */
function canWalkTo(
  map: GameMap,
  spawn: string,
  { rect }: Warp,
  waysOpen: boolean,
): boolean {
  const grid = map.collision.clone();
  for (const { kind, min, max } of map.puzzles) {
    const isWay = kind === "bramble" || kind === "shallow_water";
    if (isSolidPiece(kind) && !(isWay && waysOpen)) {
      grid.setBlocked(cellsRect(min, max), true);
    }
  }
  if (!waysOpen) {
    map.gates.forEach((gate) => grid.setBlocked(gate.rect, true));
  }

  const start = standingCell(grid, map.spawn(spawn)!);
  const { minCol, minRow, maxCol, maxRow } = cellRange(rect);
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (findPath(grid, start, { col, row })) {
        return true;
      }
    }
  }
  return false;
}

/** The maps that the critter can get to on foot from the start of the game. */
function mapsOnFoot(waysOpen: boolean): string[] {
  const { gameMaps } = readContent(assetsDir);
  // A Set also visits what is added to it during the loop.
  const arrivals = new Set(["village/start"]);
  for (const arrival of arrivals) {
    const [name, spawn] = arrival.split("/");
    const map = gameMaps.get(name)!.value;
    for (const warp of map.warps) {
      if (canWalkTo(map, spawn, warp, waysOpen)) {
        arrivals.add(`${warp.targetMap}/${warp.targetSpawn}`);
      }
    }
  }
  const names = [...arrivals].map((arrival) => arrival.split("/")[0]);
  return [...new Set(names)].sort();
}

describe("the shipped content", () => {
  // The lists may grow: a new quest needs no change here.
  it("loads, with every record under its id", () => {
    const content = readContent(assetsDir);

    expect([...content.quests.keys()]).toEqual(
      expect.arrayContaining([
        "berry_pie",
        "fix_bridge",
        "missing_hat",
        "scared_mouse",
        "sleepy_tree",
        "slimes_in_the_berry_patch",
      ]),
    );
    const villagers = [
      "baker_badger",
      "beaver_woodcutter",
      "grandma_hedgehog",
      "mayor_owl",
      "pip_mouse",
    ];
    expect([...content.dialogues.keys()]).toEqual(
      expect.arrayContaining(villagers),
    );
    expect(content.villagers).toEqual(expect.arrayContaining(villagers));
    expect([...content.rigs.keys()]).toEqual(
      expect.arrayContaining([
        "bunny",
        "doll_dancer",
        "doll_explorer",
        "doll_star",
        "emberpup",
        "fox",
        "hedgehog",
        "horse",
        "leafling",
        "pony",
        "puddlefin",
        "zapbug",
      ]),
    );
    expect(content.strings.get("sv")?.value.get("npc.mayor_owl.name")).toBe(
      "Borgmästare Uggla",
    );
    expect(content.strings.get("en")?.value.get("npc.mayor_owl.name")).toBe(
      "Mayor Owl",
    );
    expect(content.maps.get("village")).toEqual({
      file: "maps/village.tmj",
      value: expect.arrayContaining(["mayor_owl", "grandma_hedgehog"]),
    });
  });

  // A file the reader does not read is one whose mistakes reach the game
  // unchecked. When a new format lands, read it in readContent.
  it("has no data file, map or part sheet that the reader leaves unread", () => {
    const { filesRead } = readContent(assetsDir);

    const unread = listFiles(assetsDir).filter(
      (path) => /\.(json|tmj)$/.test(path) && !filesRead.has(path),
    );
    expect(unread).toEqual([]);
  });

  // A failure lists the problems, each starting with the file to correct.
  it("has no broken references and no missing texts", () => {
    expect(lint(readContent(assetsDir))).toEqual([]);
  });

  it.each([
    {
      ways: "every gate, bramble and shallow water closed",
      waysOpen: false,
      maps: ["house", "meadow", "village"],
    },
    {
      ways: "all of them open",
      waysOpen: true,
      maps: [
        "bramble_thicket",
        "glow_cave",
        "house",
        "meadow",
        "pebble_beach",
        "shell_grotto",
        "tree_roots",
        "village",
        "woods",
      ],
    },
  ])(
    "lets the critter walk from the start of the village to $maps with $ways",
    ({ waysOpen, maps }) => {
      expect(mapsOnFoot(waysOpen)).toEqual(maps);
    },
  );

  // These open only with ?map=. The bosses also stand in maps that are reached.
  it("leaves only the boss rooms and the test maps out of reach on foot", () => {
    const reached = mapsOnFoot(true);

    const unreached = [...readContent(assetsDir).gameMaps.keys()].filter(
      (name) => !reached.includes(name),
    );
    expect(unreached.sort()).toEqual([
      "bristleconeroom",
      "crabroom",
      "dark_test",
      "gate_test",
      "grubroom",
      "puzzle_test",
      "queenroom",
      "testroom",
    ]);
  });
});
