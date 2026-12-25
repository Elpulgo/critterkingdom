import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Box3,
  DirectionalLight,
  InstancedMesh,
  Matrix4,
  PointLight,
  Raycaster,
  Texture,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { biomeLook } from "../../src/render/world/biomes.ts";
import { createMapScene } from "../../src/render/world/mapScene.ts";
import { placeProps } from "../../src/render/world/propPlacement.ts";
import { buildTerrain, materialOf } from "../../src/render/world/terrain.ts";
import { createWallStickers } from "../../src/render/world/wallStickers.ts";
import { type GameMap, parseMap } from "../../src/rules/world/tilemap.ts";
import { listFiles } from "../assets/assetList.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

/** What v1 makes of the village; a Go test in internal/world keeps it true. */
const v1VillageFile = fileURLToPath(
  new URL("../../../internal/world/testdata/v2_village.json", import.meta.url),
);

/** The maps for trying things out, which are not part of the game. */
const TEST_MAPS = new Set([
  "dark_test",
  "gate_test",
  "puzzle_test",
  "testroom",
]);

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

/** Every cell of a map, row by row. */
function cellsOf(map: GameMap): { col: number; row: number }[] {
  return Array.from({ length: map.cols * map.rows }, (_, index) => ({
    col: index % map.cols,
    row: Math.floor(index / map.cols),
  }));
}

/** The cells whose top is not at the ground plane. */
function raisedCells(map: GameMap): { col: number; row: number }[] {
  return cellsOf(map).filter(({ col, row }) => map.heightAt(col, row) !== 0);
}

/** The types of the tiles in the ground layer; "" for a tile without one. */
function groundTypes(map: GameMap): Set<string> {
  const ground = map.tileLayer("ground")!;
  const types = new Set<string>();
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const gid = ground.at(col, row);
      if (gid) {
        types.add(map.tile(gid)?.type ?? "");
      }
    }
  }
  return types;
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

  it("turn and scale nothing, leave the model of every prop to its kind, and raise the ground of four maps", () => {
    const maps = parseShippedMaps();
    for (const [name, map] of maps) {
      const changed = map.props.filter(
        ({ rotation, scale, model }) =>
          rotation !== 0 || scale !== 1 || model !== "",
      );
      expect(changed, name).toEqual([]);
    }

    const raised = [...maps].filter(([, map]) => raisedCells(map).length > 0);
    expect(raised.map(([name]) => name).sort()).toEqual([
      "bramble_thicket",
      "meadow",
      "village",
      "woods",
    ]);
  });

  it("make every raised cell solid, so the critter never walks onto one", () => {
    for (const [name, map] of parseShippedMaps()) {
      const walkable = raisedCells(map).filter(
        ({ col, row }) => !map.collision.solid(col, row),
      );
      expect(walkable, name).toEqual([]);
    }
  });

  it.each([
    {
      name: "village",
      paths: ["39,15", "39,16"],
      rocks: [],
    },
    {
      name: "meadow",
      paths: ["30,0", "31,0", "0,15", "0,16"],
      rocks: ["38,6", "39,6", "38,9", "39,9"],
    },
  ])(
    "raise the rim of the $name by half a unit except where a path leaves it, and the rocks at a cave mouth by one and a half",
    ({ name, paths, rocks }) => {
      const map = parseShippedMaps().get(name)!;

      const wrong = cellsOf(map).filter(({ col, row }) => {
        const cell = `${col},${row}`;
        const onRim =
          col === 0 ||
          row === 0 ||
          col === map.cols - 1 ||
          row === map.rows - 1;
        const bank = onRim && !paths.includes(cell) ? 0.5 : 0;
        const want = rocks.includes(cell) ? 1.5 : bank;
        return map.heightAt(col, row) !== want;
      });
      expect(wrong).toEqual([]);
    },
  );

  it.each(["woods", "bramble_thicket"])(
    "raise exactly the solid tree cells of the %s by half a unit",
    (name) => {
      const map = parseShippedMaps().get(name)!;
      const decor = map.tileLayer("decor")!;

      const wrong = cellsOf(map).filter(({ col, row }) => {
        const forest =
          map.tile(decor.at(col, row))?.type === "tree" &&
          map.collision.solid(col, row);
        return map.heightAt(col, row) !== (forest ? 0.5 : 0);
      });
      expect(wrong).toEqual([]);
    },
  );

  it("have a ground material for every type of ground tile, so none turns to grass by accident", () => {
    for (const [name, map] of parseShippedMaps()) {
      expect(
        [...groundTypes(map)].filter((type) => !materialOf(type)),
        name,
      ).toEqual([]);
    }
  });

  it.each([
    { name: "pebble_beach", materials: ["sand", "water"] },
    { name: "house", materials: ["floor", "path", "wall"] },
  ])("draw the $name with the ground $materials", ({ name, materials }) => {
    const terrain = buildTerrain(parseShippedMaps().get(name)!);

    expect([...terrain.keys()].sort()).toEqual(materials);
  });

  it("have a model for every prop of the game", () => {
    const maps = [...parseShippedMaps()].filter(
      ([name]) => !TEST_MAPS.has(name),
    );
    expect(maps).toHaveLength(13);

    for (const [name, map] of maps) {
      expect(placeProps(map).unknown, name).toEqual([]);
    }
  });

  it("have a biome with a look of its own, which no other biome shares", () => {
    const looks = new Map<string, string>();
    for (const [name, map] of parseShippedMaps()) {
      const look = biomeLook(map);
      expect(look, `${name}, of the biome ${map.biome}`).toBeDefined();
      looks.set(`${map.biome}, dark: ${map.dark}`, JSON.stringify(look));
    }

    expect(new Set(looks.values()).size).toBe(looks.size);
  });

  it("have no sun when they are dark", () => {
    const dark = [...parseShippedMaps()].filter(([, map]) => map.dark);
    expect(dark.map(([name]) => name).sort()).toEqual([
      "dark_test",
      "glow_cave",
      "shell_grotto",
    ]);

    for (const [name, map] of dark) {
      const suns: DirectionalLight[] = [];
      createMapScene(map).scene.traverse((object) => {
        if (object instanceof DirectionalLight) {
          suns.push(object);
        }
      });
      expect(suns, name).toEqual([]);
    }
  });

  it("show one sunflower, two tiles tall, at each checkpoint: on its bottom edge, and not in a wall below it", () => {
    const shown = [...parseShippedMaps()].flatMap(([name, map]) => {
      const meshes = createMapScene(map).scene.getObjectsByProperty(
        "name",
        "sunflower",
      ) as InstancedMesh[];
      return meshes.flatMap((mesh) => {
        const { max } = new Box3().setFromObject(mesh, true);
        return Array.from({ length: mesh.count }, (_, index) => {
          const matrix = new Matrix4();
          mesh.getMatrixAt(index, matrix);
          const { x, y, z } = new Vector3().setFromMatrixPosition(matrix);
          return { name, x, y, z, top: max.y, clearOfWall: max.z <= z };
        });
      });
    });

    const flower = { y: 0, top: expect.closeTo(2, 1), clearOfWall: true };
    expect(shown.sort((a, b) => a.name.localeCompare(b.name))).toEqual([
      { name: "bramble_thicket", x: 30.5, z: 8, ...flower },
      // A raised wall begins right at the bottom edge of this one.
      { name: "glow_cave", x: 34, z: 18, ...flower },
      { name: "shell_grotto", x: 30.5, z: 8, ...flower },
      { name: "tree_roots", x: 30.5, z: 8, ...flower },
    ]);
  });

  it("show the stickers and the empty places for them on top of the raised wall of the house", async () => {
    const house = parseShippedMaps().get("house")!;
    const stickers = await createWallStickers(
      house,
      ["frog"],
      // Stands in for the asset loader.
      async () => new Texture(),
    );
    // One slot has a sticker, and the other three show the mark.
    stickers.update((objectId) => (objectId === 9 ? "frog" : undefined));
    const { scene } = createMapScene(house);
    scene.updateMatrixWorld(true);

    const shown = stickers.object.children.map((mesh) => {
      const { min, max } = new Box3().setFromObject(mesh, true);
      const { x, z } = mesh.position;
      const down = new Raycaster(
        new Vector3(x, 10, z),
        new Vector3(0, -1, 0),
      ).intersectObject(scene)[0];
      expect(down.point.y).toBeGreaterThan(0);
      return {
        x,
        z,
        lowest: min.y - down.point.y,
        highest: max.y - down.point.y,
      };
    });

    const onTop = { z: 1.5, lowest: 0, highest: 0 };
    expect(shown).toEqual([
      { x: 2.5, ...onTop },
      { x: 3.5, ...onTop },
      { x: 4.5, ...onTop },
      { x: 7.5, ...onTop },
    ]);
  });

  it("give the village trees", () => {
    const { props } = parseShippedMaps().get("village")!;

    expect(props.map((prop) => prop.kind)).toContain("tree");
  });

  it.each([
    { name: "glow_cave", lights: 4 },
    { name: "shell_grotto", lights: 4 },
    { name: "dark_test", lights: 4 },
    { name: "village", lights: 0 },
    { name: "meadow", lights: 0 },
    { name: "tree_roots", lights: 0 },
  ])("give $name $lights point lights", ({ name, lights }) => {
    const { scene } = createMapScene(parseShippedMaps().get(name)!);

    const pointLights: PointLight[] = [];
    scene.traverse((object) => {
      if (object instanceof PointLight) {
        pointLights.push(object);
      }
    });
    expect(pointLights).toHaveLength(lights);
  });
});
