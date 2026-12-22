import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { resolveWarp, type Warp } from "./markers";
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

function rect(minX: number, minY: number, maxX: number, maxY: number): Rect {
  return new Rect(new Vec(minX, minY), new Vec(maxX, maxY));
}

describe("the spawns of a map", () => {
  it("are found by name, and the first is the default", () => {
    const map = mapWith(
      { id: 2, name: "start", type: "player_spawn", x: 256, y: 384 },
      { id: 3, name: "from_house", type: "player_spawn", x: 512, y: 128 },
    );

    expect(map.spawn("from_house")).toEqual(new Vec(4, 1));
    expect(map.spawn("start")).toEqual(new Vec(2, 3));
    expect(map.spawn("from_meadow")).toBeUndefined();
    expect(map.defaultSpawn()).toEqual(new Vec(2, 3));
    expect(mapWith().defaultSpawn()).toBeUndefined();
  });
});

describe("a warp", () => {
  const door: Warp = {
    rect: rect(1, 2, 3, 3),
    targetMap: "house",
    targetSpawn: "from_village",
  };

  it.each([
    { name: "on its top left corner", pos: new Vec(1, 2), want: door },
    {
      name: "just inside its bottom right corner",
      pos: new Vec(2.99, 2.99),
      want: door,
    },
    { name: "on its right edge", pos: new Vec(3, 2.5), want: undefined },
    { name: "on its bottom edge", pos: new Vec(1.875, 3), want: undefined },
    { name: "left of it", pos: new Vec(0.99, 2.5), want: undefined },
    { name: "above it", pos: new Vec(2, 1.99), want: undefined },
  ])("holds a point or not: $name", ({ pos, want }) => {
    const map = mapWith({
      id: 4,
      name: "door",
      type: "warp",
      x: 128,
      y: 256,
      width: 256,
      height: 128,
      properties: props({ target_map: "house", target_spawn: "from_village" }),
    });

    expect(map.warpAt(pos)).toEqual(want);
  });
});

describe("the spawn zones of a map", () => {
  it("carry their area, habitat, id and default or given limits", () => {
    const map = mapWith(
      {
        id: 7,
        name: "lily_shore",
        type: "spawn_zone",
        x: 128,
        y: 256,
        width: 512,
        height: 256,
        properties: props({ habitat: "pond" }),
      },
      {
        id: 9,
        name: "",
        type: "spawn_zone",
        x: 0,
        y: 0,
        width: 256,
        height: 128,
        properties: props({ habitat: "meadow", max: 5, respawn_s: 12.5 }),
      },
    );

    expect(map.spawnZones).toEqual([
      {
        id: "lily_shore",
        rect: rect(1, 2, 5, 4),
        habitat: "pond",
        max: 3,
        respawnSeconds: 60,
      },
      {
        id: "zone-9",
        rect: rect(0, 0, 2, 1),
        habitat: "meadow",
        max: 5,
        respawnSeconds: 12.5,
      },
    ]);
  });
});

describe("the villagers of a map", () => {
  it("start at the centre of the rectangle they wander in, or stand still on a point", () => {
    const map = mapWith(
      {
        id: 7,
        type: "npc",
        x: 128,
        y: 256,
        width: 384,
        height: 384,
        properties: props({ id: "baker_badger" }),
      },
      {
        id: 9,
        type: "npc",
        x: 640,
        y: 384,
        point: true,
        properties: props({ id: "grandma_hedgehog" }),
      },
    );

    expect(map.npcs).toEqual([
      {
        objectId: 7,
        id: "baker_badger",
        pos: new Vec(2.5, 3.5),
        area: rect(1, 2, 4, 5),
      },
      {
        objectId: 9,
        id: "grandma_hedgehog",
        pos: new Vec(5, 3),
        area: rect(5, 3, 5, 3),
      },
    ]);
  });
});

describe("the enemies and bosses of a map", () => {
  it("carry their object id and position, each kind in layer order", () => {
    const map = mapWith(
      {
        id: 7,
        type: "enemy",
        x: 320,
        y: 200,
        properties: props({ enemy: "thistle_beast" }),
      },
      {
        id: 12,
        type: "boss",
        x: 640,
        y: 320,
        properties: props({ boss: "grumbling_grub" }),
      },
      {
        id: 9,
        type: "enemy",
        x: 64,
        y: 448,
        properties: props({ enemy: "sulky_slime" }),
      },
      {
        id: 10,
        type: "boss",
        x: 96,
        y: 480,
        properties: props({ boss: "other_boss" }),
      },
    );

    expect(map.enemies).toEqual([
      {
        objectId: 7,
        enemyId: "thistle_beast",
        pos: new Vec(2.5, 1.5625),
        explorerOnly: false,
      },
      {
        objectId: 9,
        enemyId: "sulky_slime",
        pos: new Vec(0.5, 3.5),
        explorerOnly: false,
      },
    ]);
    expect(map.bosses).toEqual([
      { objectId: 12, bossId: "grumbling_grub", pos: new Vec(5, 2.5) },
      { objectId: 10, bossId: "other_boss", pos: new Vec(0.75, 3.75) },
    ]);
  });

  it.each([
    { name: "true", extra: { explorer_only: true }, want: true },
    { name: "false", extra: { explorer_only: false }, want: false },
    { name: "absent", extra: {}, want: false },
  ])(
    "leave an enemy out on Little Explorer only when explorer_only is true: $name",
    ({ extra, want }) => {
      const map = mapWith({
        id: 7,
        type: "enemy",
        properties: props({ enemy: "thistle_beast", ...extra }),
      });

      expect(map.enemies.map((enemy) => enemy.explorerOnly)).toEqual([want]);
    },
  );
});

describe("the items of a map", () => {
  it("lie on their point or at the centre of their rectangle, in layer order", () => {
    const map = mapWith(
      {
        id: 12,
        type: "item",
        x: 640,
        y: 384,
        point: true,
        properties: props({ item_id: "grandmas_hat", quest: "missing_hat" }),
      },
      { id: 3, type: "npc", properties: props({ id: "baker_badger" }) },
      {
        id: 5,
        type: "item",
        x: 256,
        y: 128,
        width: 256,
        height: 128,
        properties: props({ item_id: "berry" }),
      },
    );

    expect(map.items).toEqual([
      {
        objectId: 12,
        itemId: "grandmas_hat",
        quest: "missing_hat",
        pos: new Vec(5, 3),
      },
      { objectId: 5, itemId: "berry", quest: "", pos: new Vec(3, 1.5) },
    ]);
  });
});

describe("parseMap", () => {
  const targets = { target_map: "meadow", target_spawn: "from_village" };

  it.each<{ name: string; objects: object[]; want: string }>([
    {
      name: "a spawn without a name",
      objects: [{ id: 11, name: "", type: "player_spawn" }],
      want: "objects object 11: player_spawn has no name",
    },
    {
      name: "a spawn name that is used twice",
      objects: [
        { id: 11, name: "start", type: "player_spawn" },
        { id: 12, name: "start", type: "player_spawn", x: 256 },
      ],
      want: 'objects object 12: player_spawn name "start" is already used by object 11',
    },
    {
      name: "a warp without target_map",
      objects: [
        {
          id: 13,
          type: "warp",
          ...oneTile,
          properties: props({ target_spawn: "from_village" }),
        },
      ],
      want: "objects object 13: warp has no string property target_map",
    },
    {
      name: "a warp with an empty target_map",
      objects: [
        {
          id: 13,
          type: "warp",
          ...oneTile,
          properties: props({ ...targets, target_map: "" }),
        },
      ],
      want: "objects object 13: warp has no string property target_map",
    },
    {
      name: "a warp without target_spawn",
      objects: [
        {
          id: 14,
          type: "warp",
          ...oneTile,
          properties: props({ target_map: "meadow" }),
        },
      ],
      want: "objects object 14: warp has no string property target_spawn",
    },
    {
      name: "a warp without width",
      objects: [
        {
          id: 15,
          type: "warp",
          ...oneTile,
          width: 0,
          properties: props(targets),
        },
      ],
      want: "objects object 15: warp has size 0x1; want a rectangle with positive width and height",
    },
    {
      name: "a warp without height",
      objects: [
        {
          id: 16,
          type: "warp",
          ...oneTile,
          height: 0,
          properties: props(targets),
        },
      ],
      want: "objects object 16: warp has size 1x0; want a rectangle with positive width and height",
    },
    {
      name: "a spawn zone without width",
      objects: [
        {
          id: 21,
          type: "spawn_zone",
          ...oneTile,
          width: 0,
          properties: props({ habitat: "pond" }),
        },
      ],
      want: "objects object 21: spawn_zone has size 0x1",
    },
    {
      name: "a spawn zone without height",
      objects: [
        {
          id: 22,
          type: "spawn_zone",
          ...oneTile,
          height: 0,
          properties: props({ habitat: "pond" }),
        },
      ],
      want: "objects object 22: spawn_zone has size 1x0",
    },
    {
      name: "a spawn zone without a habitat",
      objects: [{ id: 23, type: "spawn_zone", ...oneTile }],
      want: "objects object 23: spawn_zone has no string property habitat",
    },
    ...[0, 1.5, "5"].map((max) => ({
      name: `a spawn zone whose max is ${JSON.stringify(max)}`,
      objects: [
        {
          id: 24,
          type: "spawn_zone",
          ...oneTile,
          properties: props({ habitat: "pond", max }),
        },
      ],
      want: `objects object 24: spawn_zone property max is ${JSON.stringify(max)}; want a whole number of at least 1`,
    })),
    ...[-1, "60"].map((respawn) => ({
      name: `a spawn zone whose respawn_s is ${JSON.stringify(respawn)}`,
      objects: [
        {
          id: 25,
          type: "spawn_zone",
          ...oneTile,
          properties: props({ habitat: "pond", respawn_s: respawn }),
        },
      ],
      want: `objects object 25: spawn_zone property respawn_s is ${JSON.stringify(respawn)}; want a number of seconds of at least 0`,
    })),
    {
      name: "a spawn zone name that is used twice",
      objects: [26, 27].map((id) => ({
        id,
        name: "shore",
        type: "spawn_zone",
        ...oneTile,
        properties: props({ habitat: "pond" }),
      })),
      want: 'objects object 27: spawn_zone id "shore" is already used by object 26',
    },
    {
      name: "a villager without an id",
      objects: [{ id: 21, type: "npc" }],
      want: "objects object 21: npc has no string property id",
    },
    {
      name: "a villager with an empty id",
      objects: [{ id: 22, type: "npc", properties: props({ id: "" }) }],
      want: "objects object 22: npc has no string property id",
    },
    {
      name: "a villager that is there twice",
      objects: [23, 24].map((id) => ({
        id,
        type: "npc",
        properties: props({ id: "mayor_owl" }),
      })),
      want: 'objects object 24: npc id "mayor_owl" is already used by object 23',
    },
    ...["enemy", "boss"].flatMap((type) =>
      [{}, { [type]: "" }, { [type]: 3 }].map((values) => ({
        name: `a marker of type ${type} with the properties ${JSON.stringify(values)}`,
        objects: [{ id: 31, type, properties: props(values) }],
        want: `objects object 31: ${type} has no string property ${type}`,
      })),
    ),
    {
      name: "an item without an item_id",
      objects: [
        { id: 31, type: "item", properties: props({ quest: "berry_pie" }) },
      ],
      want: "objects object 31: item has no string property item_id",
    },
    {
      name: "an item with an empty item_id",
      objects: [{ id: 32, type: "item", properties: props({ item_id: "" }) }],
      want: "objects object 32: item has no string property item_id",
    },
  ])("rejects $name", ({ objects, want }) => {
    expect(() => mapWith(...objects)).toThrow(want);
  });
});

describe("resolveWarp", () => {
  const maps = new Map([
    [
      "village",
      mapWith(
        { id: 1, name: "start", type: "player_spawn", x: 128, y: 128 },
        { id: 2, name: "from_house", type: "player_spawn", x: 384, y: 256 },
      ),
    ],
    [
      "house",
      mapWith(
        { id: 1, name: "by_the_bed", type: "player_spawn", x: 640, y: 128 },
        { id: 2, name: "from_village", type: "player_spawn", x: 256, y: 384 },
      ),
    ],
  ]);

  /** Its error leaves out the name, to show that resolveWarp adds it. */
  function load(name: string): GameMap {
    const map = maps.get(name);
    if (!map) {
      throw new Error("not found");
    }
    return map;
  }

  function warpTo(targetMap: string, targetSpawn: string): Warp {
    return { rect: rect(0, 0, 1, 1), targetMap, targetSpawn };
  }

  it.each([
    { map: "house", spawn: "from_village", pos: new Vec(2, 3) },
    { map: "village", spawn: "from_house", pos: new Vec(3, 2) },
  ])("leads to the spawn $spawn of the map $map", ({ map, spawn, pos }) => {
    const arrival = resolveWarp(load, warpTo(map, spawn));

    expect(arrival.map).toBe(maps.get(map));
    expect(arrival.pos).toEqual(pos);
  });

  it.each([
    {
      name: "a missing map",
      warp: warpTo("cave", "from_village"),
      want: 'warp to map "cave": not found',
    },
    {
      name: "a missing spawn",
      warp: warpTo("house", "from_cellar"),
      want: 'warp to map "house": no player_spawn named "from_cellar"',
    },
  ])("fails naming $name", ({ warp, want }) => {
    expect(() => resolveWarp(load, warp)).toThrow(want);
  });
});
