import { describe, expect, it } from "vitest";
import type { EnemyDef } from "../combat/enemies";
import { Enemy } from "../entity/enemy";
import { Rect, Vec } from "../geom/geom";
import { Grid } from "./collision";
import { createRoomLocks, type Room } from "./rooms";
import { type GameMap, parseMap } from "./tilemap";

/** A map of 6x4 tiles with these objects on its objects layer. */
function mapWith(...objects: object[]): GameMap {
  return parseMap({
    orientation: "orthogonal",
    infinite: false,
    width: 6,
    height: 4,
    tilewidth: 128,
    tileheight: 128,
    layers: [{ name: "objects", type: "objectgroup", objects }],
  });
}

/** Custom properties as Tiled writes them. */
function props(values: Record<string, unknown>): object[] {
  return Object.entries(values).map(([name, value]) => ({ name, value }));
}

/** The place and size, in Tiled pixels, of a rectangle that covers one tile. */
const oneTile = { x: 0, y: 0, width: 128, height: 128 };

/** The place and size, in Tiled pixels, of a rectangle of two by two tiles. */
const fourTiles = { x: 0, y: 0, width: 256, height: 256 };

function rect(minX: number, minY: number, maxX: number, maxY: number): Rect {
  return new Rect(new Vec(minX, minY), new Vec(maxX, maxY));
}

describe("the rooms and checkpoints of a map", () => {
  it("carry their areas, and a room its doors, also a door that comes before it", () => {
    const map = mapWith(
      {
        id: 3,
        type: "room_door",
        x: 128,
        y: 128,
        width: 128,
        height: 128,
        properties: props({ room: "bramble_hall" }),
      },
      {
        id: 4,
        name: "bramble_hall",
        type: "room",
        x: 128,
        y: 0,
        width: 384,
        height: 384,
        properties: props({ locks_doors: true }),
      },
      {
        id: 5,
        name: "meadow_patch",
        type: "room",
        x: 512,
        y: 0,
        width: 256,
        height: 256,
      },
      {
        id: 6,
        type: "room_door",
        x: 384,
        y: 256,
        width: 128,
        height: 128,
        properties: props({ room: "bramble_hall" }),
      },
      { id: 7, type: "checkpoint", x: 0, y: 256, width: 128, height: 256 },
    );

    expect(map.rooms).toEqual([
      {
        id: "bramble_hall",
        rect: rect(1, 0, 4, 3),
        locksDoors: true,
        doors: [rect(1, 1, 2, 2), rect(3, 2, 4, 3)],
      },
      {
        id: "meadow_patch",
        rect: rect(4, 0, 6, 2),
        locksDoors: false,
        doors: [],
      },
    ]);
    expect(map.checkpoints).toEqual([rect(0, 2, 1, 4)]);
  });
});

describe("the gates of a map", () => {
  it("carry their object id, area, and the light or quest that opens them", () => {
    const map = mapWith(
      {
        id: 7,
        type: "gate",
        x: 128,
        y: 256,
        width: 128,
        height: 128,
        properties: props({ needs: "light" }),
      },
      {
        id: 9,
        type: "gate",
        x: 512,
        y: 0,
        width: 128,
        height: 256,
        properties: props({ needs: "quest", quest: "fix_bridge" }),
      },
    );

    expect(map.gates).toEqual([
      { objectId: 7, rect: rect(1, 2, 2, 3), needs: "light", quest: "" },
      {
        objectId: 9,
        rect: rect(4, 0, 5, 2),
        needs: "quest",
        quest: "fix_bridge",
      },
    ]);
  });
});

describe("the wall slots of a map", () => {
  it("carry their object id and the cell they cover, up to the map's last cell", () => {
    const map = mapWith(
      { id: 8, type: "wall_slot", ...oneTile, x: 640, y: 384 },
      { id: 5, type: "wall_slot", ...oneTile },
    );

    expect(map.wallSlots).toEqual([
      { objectId: 8, rect: rect(5, 3, 6, 4) },
      { objectId: 5, rect: rect(0, 0, 1, 1) },
    ]);
  });
});

describe("parseMap", () => {
  const hall = {
    id: 1,
    name: "hall",
    type: "room",
    ...fourTiles,
    properties: props({ locks_doors: true }),
  };
  const light = props({ needs: "light" });

  it.each<{ name: string; objects: object[]; want: string }>([
    {
      name: "a room without a name",
      objects: [{ id: 31, type: "room", ...fourTiles }],
      want: "objects object 31: room has no name",
    },
    {
      name: "a room name that is used twice",
      objects: [
        hall,
        { id: 32, name: "hall", type: "room", ...fourTiles, x: 256 },
      ],
      want: 'objects object 32: room name "hall" is already used by object 1',
    },
    {
      name: "a room without width",
      objects: [{ id: 33, name: "hall", type: "room", ...fourTiles, width: 0 }],
      want: "objects object 33: room has size 0x2; want a rectangle with positive width and height",
    },
    {
      name: "a room without height",
      objects: [
        { id: 34, name: "hall", type: "room", ...fourTiles, height: 0 },
      ],
      want: "objects object 34: room has size 2x0; want a rectangle with positive width and height",
    },
    {
      name: "a room door without a size",
      objects: [
        hall,
        { id: 35, type: "room_door", properties: props({ room: "hall" }) },
      ],
      want: "objects object 35: room_door has size 0x0; want a rectangle with positive width and height",
    },
    {
      name: "a room door that names no room",
      objects: [hall, { id: 36, type: "room_door", ...oneTile }],
      want: "objects object 36: room_door has no string property room",
    },
    {
      name: "a room door that names a room the map does not have",
      objects: [
        hall,
        {
          id: 37,
          type: "room_door",
          ...oneTile,
          properties: props({ room: "cellar" }),
        },
      ],
      want: 'objects object 37: room_door names room "cellar", which the map does not have',
    },
    {
      name: "a room door before a room that does not lock its doors",
      objects: [
        {
          id: 38,
          type: "room_door",
          ...oneTile,
          properties: props({ room: "patch" }),
        },
        { id: 2, name: "patch", type: "room", ...fourTiles },
      ],
      want: 'objects object 38: room_door names room "patch", which has no locks_doors',
    },
    {
      name: "a room door of a room whose locks_doors is false",
      objects: [
        {
          id: 2,
          name: "patch",
          type: "room",
          ...fourTiles,
          properties: props({ locks_doors: false }),
        },
        {
          id: 39,
          type: "room_door",
          ...oneTile,
          properties: props({ room: "patch" }),
        },
      ],
      want: 'objects object 39: room_door names room "patch", which has no locks_doors',
    },
    {
      name: "a checkpoint without a size",
      objects: [{ id: 40, type: "checkpoint" }],
      want: "objects object 40: checkpoint has size 0x0; want a rectangle with positive width and height",
    },
    {
      name: "a gate without width",
      objects: [
        { id: 41, type: "gate", ...oneTile, width: 0, properties: light },
      ],
      want: "objects object 41: gate has size 0x1; want a rectangle with positive width and height",
    },
    {
      name: "a gate without height",
      objects: [
        { id: 42, type: "gate", ...oneTile, height: 0, properties: light },
      ],
      want: "objects object 42: gate has size 1x0; want a rectangle with positive width and height",
    },
    {
      name: "a gate that does not say what it needs",
      objects: [{ id: 43, type: "gate", ...oneTile }],
      want: 'objects object 43: gate property needs is ""; want "light" or "quest"',
    },
    {
      name: "a gate that needs something no gate opens for",
      objects: [
        {
          id: 44,
          type: "gate",
          ...oneTile,
          properties: props({ needs: "key" }),
        },
      ],
      want: 'objects object 44: gate property needs is "key"; want "light" or "quest"',
    },
    {
      name: "a gate that needs a quest but names none",
      objects: [
        {
          id: 45,
          type: "gate",
          ...oneTile,
          properties: props({ needs: "quest" }),
        },
      ],
      want: "objects object 45: gate needs quest but has no string property quest",
    },
    {
      name: "a wall slot that is two tiles wide",
      objects: [
        { id: 51, type: "wall_slot", ...oneTile, x: 128, y: 128, width: 256 },
      ],
      want: "objects object 51: wall_slot has size 2x1; want one tile, 1x1",
    },
    {
      name: "a wall slot that is two tiles high",
      objects: [
        { id: 51, type: "wall_slot", ...oneTile, x: 128, y: 128, height: 256 },
      ],
      want: "objects object 51: wall_slot has size 1x2; want one tile, 1x1",
    },
    {
      name: "a wall slot that is a point",
      objects: [{ id: 51, type: "wall_slot", x: 128, y: 128, point: true }],
      want: "objects object 51: wall_slot has size 0x0; want one tile, 1x1",
    },
    ...[
      { where: "half a tile right of a cell", x: 192, y: 128, at: "1.5, 1" },
      { where: "half a tile below a cell", x: 128, y: 192, at: "1, 1.5" },
      { where: "past the right edge", x: 768, y: 128, at: "6, 1" },
      { where: "past the bottom edge", x: 128, y: 512, at: "1, 4" },
      { where: "past the left edge", x: -128, y: 128, at: "-1, 1" },
      { where: "past the top edge", x: 128, y: -128, at: "1, -1" },
    ].map(({ where, x, y, at }) => ({
      name: `a wall slot ${where}`,
      objects: [{ id: 51, type: "wall_slot", ...oneTile, x, y }],
      want: `objects object 51: wall_slot starts at (${at}); want it on a cell of the map's 6x4 cells`,
    })),
  ])("rejects $name", ({ objects, want }) => {
    expect(() => mapWith(...objects)).toThrow(want);
  });
});

describe("a room that locks its doors", () => {
  /** Right of a doorway in cell (0, 1), of which the door covers the lower half. */
  const den: Room = {
    id: "den",
    rect: rect(0, 0, 6, 4),
    locksDoors: true,
    doors: [rect(0, 1.5, 1, 2)],
  };
  const slime: EnemyDef = {
    id: "sulky_slime",
    name: { en: "Sulky Slime", sv: "Surt Slem" },
    sprite: "enemies/sulky_slime",
    behaviour: "hop_toward",
    hp: 1,
    damage: 1,
    speed: 30,
    telegraphSeconds: 0.6,
    drops: [],
    littleExplorer: undefined,
  };
  const slimeAt = (x: number, y: number) =>
    new Enemy(
      slime,
      new Vec(x, y),
      () => 0,
      () => {},
    );
  /** The feet of a critter in the middle of the den. */
  const inside = rect(2, 2, 2.75, 2.625);

  it("shuts them when the critter steps in, and opens them for good when the last enemy is defeated", () => {
    const walls = new Grid(6, 4);
    const [first, second] = [slimeAt(4, 1), slimeAt(5, 3)];
    const locks = createRoomLocks([den], walls, [first, second]);
    expect(walls.solid(0, 1)).toBe(false);

    expect(locks.update(inside)).toEqual({ cleared: [], doorsMoved: true });
    expect(walls.solid(0, 1)).toBe(true);

    first.hit(1);
    expect(locks.update(inside)).toEqual({ cleared: [], doorsMoved: false });
    expect(walls.solid(0, 1)).toBe(true);

    second.hit(1);
    expect(locks.update(inside)).toEqual({
      cleared: ["den"],
      doorsMoved: true,
    });
    expect(walls.solid(0, 1)).toBe(false);

    expect(locks.update(inside)).toEqual({ cleared: [], doorsMoved: false });
    expect(walls.solid(0, 1)).toBe(false);
  });

  it.each([
    { where: "half outside the room", feet: rect(5.5, 2, 6.25, 2.625) },
    { where: "in the door", feet: rect(0.5, 1.4, 1.25, 2.025) },
    {
      where: "in the half of the doorway that the door leaves free",
      feet: rect(0.5, 0.8, 1.25, 1.425),
    },
  ])("stays open while the critter's feet are $where", ({ feet }) => {
    const walls = new Grid(6, 4);
    const locks = createRoomLocks([den], walls, [slimeAt(4, 1)]);

    locks.update(feet);
    expect(walls.solid(0, 1)).toBe(false);

    locks.update(inside);
    expect(walls.solid(0, 1)).toBe(true);
  });

  it("keeps a door shut that it shares with a room that opens", () => {
    const door = rect(2, 0, 3, 1);
    const left = { ...den, id: "left", rect: rect(0, 0, 4, 4), doors: [door] };
    const right = { ...left, id: "right", rect: rect(1, 0, 6, 4) };
    const walls = new Grid(6, 4);
    const [inLeft, inRight] = [slimeAt(0.5, 3), slimeAt(5, 3)];
    const locks = createRoomLocks([left, right], walls, [inLeft, inRight]);
    locks.update(inside);

    inLeft.hit(1);
    expect(locks.update(inside).cleared).toEqual(["left"]);

    expect(walls.solid(2, 0)).toBe(true);
  });
});
