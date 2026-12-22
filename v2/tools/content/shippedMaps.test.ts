import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Vec } from "../../src/rules/geom/geom.ts";
import { type GameMap, parseMap } from "../../src/rules/world/tilemap.ts";
import { listFiles } from "../assets/assetList.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

/** What v1 makes of the village; a Go test in internal/world keeps it true. */
const v1VillageFile = fileURLToPath(
  new URL("../../../internal/world/testdata/v2_village.json", import.meta.url),
);

/** Parses every map of the assets folder, by map name. */
function parseShippedMaps(): Map<string, GameMap> {
  const files = listFiles(assetsDir).filter((file) =>
    /^maps\/[^/]+\.tmj$/.test(file),
  );
  return new Map(
    files.map((file) => {
      const json: unknown = JSON.parse(
        readFileSync(join(assetsDir, file), "utf8"),
      );
      try {
        return [posix.parse(file).name, parseMap(json)];
      } catch (error) {
        throw new Error(`${file} does not parse`, { cause: error });
      }
    }),
  );
}

describe("the shipped maps", () => {
  it("all parse", () => {
    expect([...parseShippedMaps().keys()].sort()).toEqual([
      "bramble_thicket",
      "bristleconeroom",
      "crabroom",
      "dark_test",
      "gate_test",
      "glow_cave",
      "grubroom",
      "house",
      "meadow",
      "pebble_beach",
      "puzzle_test",
      "queenroom",
      "shell_grotto",
      "testroom",
      "tree_roots",
      "village",
      "woods",
    ]);
  });

  it("give the village its size and its solid cells", () => {
    const grid = parseShippedMaps().get("village")!.collision;

    let solidCells = 0;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        solidCells += grid.solid(col, row) ? 1 : 0;
      }
    }
    expect({ cols: grid.cols, rows: grid.rows, solidCells }).toEqual({
      cols: 40,
      rows: 30,
      solidCells: 217,
    });
  });

  it("give the village its spawns, in the order of the map", () => {
    const village = parseShippedMaps().get("village")!;

    expect(village.spawns.map((spawn) => spawn.name)).toEqual([
      "start",
      "from_house",
      "from_meadow",
      "from_roots",
    ]);
    expect(village.spawn("start")).toEqual(new Vec(20.5, 19.5));
  });

  it("give the village the spawns and the blocked tiles that v1 gives it", () => {
    const { spawns, collision } = parseShippedMaps().get("village")!;
    const v1Village: unknown = JSON.parse(readFileSync(v1VillageFile, "utf8"));

    // A tile is 16 world pixels wide in v1 and 1 world unit in v2.
    expect({
      spawns: spawns.map(({ name, pos }) => ({
        name,
        x: pos.x * 16,
        y: pos.y * 16,
      })),
      blocked: Array.from({ length: collision.rows }, (_, row) =>
        Array.from({ length: collision.cols }, (_, col) =>
          collision.solid(col, row) ? "#" : ".",
        ).join(""),
      ),
    }).toEqual(v1Village);
  });

  it("give the puzzle test map every kind of piece that is placed on it", () => {
    const { puzzles } = parseShippedMaps().get("puzzle_test")!;

    expect([...new Set(puzzles.map((piece) => piece.kind))].sort()).toEqual([
      "door",
      "flower_switch",
      "mushroom",
      "painting",
      "pot",
      "push_block",
      "step_tile",
    ]);
  });

  it("turn, scale and raise nothing, and leave the model of every prop to its kind", () => {
    for (const [name, map] of parseShippedMaps()) {
      const changed = map.props.filter(
        ({ rotation, scale, model }) =>
          rotation !== 0 || scale !== 1 || model !== "",
      );
      expect(changed, name).toEqual([]);

      const raised: string[] = [];
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (map.heightAt(col, row) !== 0) {
            raised.push(`${col},${row}`);
          }
        }
      }
      expect(raised, name).toEqual([]);
    }
  });

  it("give the village trees", () => {
    const { props } = parseShippedMaps().get("village")!;

    expect(props.map((prop) => prop.kind)).toContain("tree");
  });
});
