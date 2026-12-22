import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Player } from "../../src/rules/entity/player.ts";
import { type Rect, Vec } from "../../src/rules/geom/geom.ts";
import type { Grid } from "../../src/rules/world/collision.ts";
import { PointerWalk } from "../../src/rules/world/pointerWalk.ts";
import { parseMap } from "../../src/rules/world/tilemap.ts";
import { standingWalls, walkableArea } from "../../src/rules/world/walls.ts";

const villageFile = new URL(
  "../../../assets/maps/village.tmj",
  import.meta.url,
);

const NO_INPUT = new Vec(0, 0);
const UP = new Vec(0, -1);
const DOWN = new Vec(0, 1);
const LEFT = new Vec(-1, 0);
const RIGHT = new Vec(1, 0);
const UP_RIGHT = new Vec(1, -1).normalized();

/** Puts a player on a spawn of the shipped village, as play starts there. */
function enterVillage(spawn: string): {
  player: Player;
  walls: Grid;
  area: Rect;
} {
  const village = parseMap(JSON.parse(readFileSync(villageFile, "utf8")));
  const player = new Player(village.spawn(spawn)!);
  const walls = standingWalls(village);
  player.walls = walls;
  return { player, walls, area: walkableArea(village) };
}

/** Holds a direction for some seconds, at 60 ticks per second. */
function hold(player: Player, dir: Vec, seconds: number, area: Rect): void {
  for (let tick = 0; tick < seconds * 60; tick++) {
    player.update(1 / 60, dir, area);
  }
}

/** Holds the pointer on a spot for some seconds, at 60 ticks per second. */
function holdPointer(
  { player, walls, area }: ReturnType<typeof enterVillage>,
  point: Vec,
  seconds: number,
): void {
  const pointerWalk = new PointerWalk();
  const commands = {
    move: NO_INPUT,
    pointer: { point },
    paw: false,
    backpack: false,
  };
  for (let tick = 0; tick < seconds * 60; tick++) {
    pointerWalk.steer(player, commands, walls, area);
    player.update(1 / 60, commands.move, area);
  }
}

/** Expects a point up to the rounding of summed steps. */
function expectNear(got: Vec, x: number, y: number): void {
  expect(got.x).toBeCloseTo(x, 5);
  expect(got.y).toBeCloseTo(y, 5);
}

// The cells below are column, row in the blocked rows that v1 gives the village,
// in internal/world/testdata/v2_village.json. The feet box reaches 0.375 to each
// side of the player's position and 0.625 up from it.
describe("a player in the shipped village", () => {
  it.each([
    // From (20.5, 19.5), against the right side of cell 9, 19.
    { spawn: "start", way: "left", dir: LEFT, x: 10.375, y: 19.5 },
    // From (20.5, 19.5), against the left side of cell 33, 19.
    { spawn: "start", way: "right", dir: RIGHT, x: 32.625, y: 19.5 },
    // From (11.5, 12.5), into the doorway and against the house, cell 11, 9.
    { spawn: "from_house", way: "up", dir: UP, x: 11.5, y: 10.625 },
    // From (11.5, 12.5), against the top of cell 11, 29, in the bottom row.
    { spawn: "from_house", way: "down", dir: DOWN, x: 11.5, y: 29 },
  ])(
    "who walks $way from $spawn stops against the first cell that v1 blocks",
    ({ spawn, dir, x, y }) => {
      const { player, area } = enterVillage(spawn);

      hold(player, dir, 5, area);

      expectNear(player.pos, x, y);
    },
  );

  it("slides along the front of the house when walking into it diagonally", () => {
    const { player, area } = enterVillage("from_house");

    hold(player, UP_RIGHT, 1, area);

    // Up to the bottom of cells 12 to 14, 10, and right from 11.5 for a whole
    // second at 4.5 / √2 = 3.18198.
    expectNear(player.pos, 14.68198, 11.625);
  });

  it("is stopped at the edge of the shallow water", () => {
    const { player, area } = enterVillage("start");
    player.walkTo(new Vec(13.5, 27.5));
    hold(player, NO_INPUT, 3, area);
    expectNear(player.pos, 13.5, 27.5);

    hold(player, UP, 5, area);

    // Against the bottom of the brook, cell 13, 25, which the map itself leaves
    // open: the first wall behind it is cell 13, 23.
    expectNear(player.pos, 13.5, 26.625);
  });

  it("stops at the edge of the map with its feet box inside", () => {
    const { player, area } = enterVillage("start");

    hold(player, UP, 5, area);

    // Against the row of walls along the top of the map, cell 20, 0.
    expectNear(player.box().min, 20.125, 1);
    expectNear(player.box().max, 20.875, 1.625);
  });

  it("walks around the house to a spot behind it that the pointer is held on", () => {
    const village = enterVillage("start");

    // From (20.5, 19.5) to cell 8, 3. A straight walk there ends against the
    // front of the house, cells 8 to 14, 5 to 10, and does not slide off it.
    holdPointer(village, new Vec(8.25, 3.5), 8);

    expectNear(village.player.pos, 8.25, 3.5);
    expect(village.player.target()).toBeUndefined();
    expect(village.player.moved()).toBe(false);
  });
});
