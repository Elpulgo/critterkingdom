import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { placeProps } from "./propPlacement";

const TILES = [
  "grass",
  "roof",
  "wall",
  "door",
  "tree",
  "tuft",
  "flower",
  "rock",
];
const [GRASS, ROOF, WALL, DOOR, TREE, TUFT, FLOWER, ROCK] = TILES.map(
  (_, id) => id + 1,
);
const EMPTY = 0;

/** What a test map holds besides grass; places and sizes in Tiled pixels. */
interface MapContents {
  ground?: number[][];
  decor?: number[][];
  props?: object[];
  objects?: object[];
}

/** A map as large as its tile layers, or else of 4 by 4 cells. */
function mapWith({ ground, decor, props, objects }: MapContents): GameMap {
  const rows = ground ??
    decor?.map((row) => row.map(() => GRASS)) ?? [
      [GRASS, GRASS, GRASS, GRASS],
      [GRASS, GRASS, GRASS, GRASS],
      [GRASS, GRASS, GRASS, GRASS],
      [GRASS, GRASS, GRASS, GRASS],
    ];
  const size = { width: rows[0].length, height: rows.length };
  const tileLayer = (name: string, cells: number[][]): object => ({
    name,
    type: "tilelayer",
    ...size,
    data: cells.flat(),
  });
  const objectLayer = (name: string, list: object[] = []): object => ({
    name,
    type: "objectgroup",
    objects: list.map((object, index) => ({ id: index + 1, ...object })),
  });
  return parseMap({
    orientation: "orthogonal",
    ...size,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [
      {
        firstgid: 1,
        name: "t",
        tilecount: TILES.length,
        tiles: TILES.map((type, id) => ({ id, type })),
      },
    ],
    layers: [
      tileLayer("ground", rows),
      ...(decor ? [tileLayer("decor", decor)] : []),
      objectLayer("props", props),
      objectLayer("objects", objects),
    ],
  });
}

const oneTile = { x: 0, y: 0, width: 128, height: 128 };

/** Custom properties as Tiled writes them. */
function properties(values: Record<string, unknown>): object[] {
  return Object.entries(values).map(([name, value]) => ({ name, value }));
}

function readShippedMap(name: string): GameMap {
  const file = new URL(`../../../../assets/maps/${name}.tmj`, import.meta.url);
  return parseMap(JSON.parse(readFileSync(file, "utf8")));
}

/** How many placements of a map each model has. */
function countModels(map: GameMap): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { model } of placeProps(map).placements) {
    counts[model] = (counts[model] ?? 0) + 1;
  }
  return counts;
}

describe("the props layer", () => {
  it.each([
    { type: "tree", asks: {}, model: "tree" },
    { type: "tree_small", asks: {}, model: "tree" },
    { type: "bush", asks: {}, model: "bush" },
    { type: "berry_bush_full", asks: {}, model: "bush" },
    { type: "rock", asks: {}, model: "rock" },
    { type: "rock_small", asks: {}, model: "rock" },
    { type: "fence_gate", asks: {}, model: "fence" },
    { type: "house", asks: {}, model: "house" },
    { type: "tree", asks: { model: "rock" }, model: "rock" },
    {
      type: "quest_prop",
      asks: { sprite_before: "big_tree_sleepy" },
      model: "big_tree",
    },
  ])("shows a $type with the properties $asks as a $model", (row) => {
    const prop = {
      ...oneTile,
      type: row.type,
      properties: properties(row.asks),
    };

    expect(countModels(mapWith({ props: [prop] }))).toEqual({ [row.model]: 1 });
  });

  it("leaves out props without a model and names each kind of them once", () => {
    const { placements, unknown } = placeProps(
      mapWith({
        props: [
          { ...oneTile, type: "piano" },
          { ...oneTile, type: "piano" },
          {
            ...oneTile,
            type: "tree",
            properties: properties({ model: "windmill" }),
          },
          {
            ...oneTile,
            type: "quest_prop",
            properties: properties({ sprite_before: "well_dry" }),
          },
        ],
      }),
    );

    expect(placements).toEqual([]);
    expect(unknown).toEqual(["piano", "windmill", "well_dry"]);
  });

  it("names the model that is missing for after a quest before that quest is done", () => {
    const well = {
      ...oneTile,
      type: "quest_prop",
      properties: properties({
        quest: "sleepy_tree",
        sprite_before: "rock",
        sprite_after: "well_full",
      }),
    };

    expect(placeProps(mapWith({ props: [well] })).unknown).toEqual([
      "well_full",
    ]);
  });

  it("stands a prop on the raised cell under its centre, turned and scaled", () => {
    const { placements } = placeProps(
      mapWith({
        // The centre is at (2, 1.5): in the raised cell, unlike the left half.
        props: [
          {
            type: "tree",
            x: 128,
            y: 128,
            width: 256,
            height: 128,
            properties: properties({ rotation: 90, scale: 1.5 }),
          },
        ],
        objects: [
          {
            type: "height_area",
            x: 256,
            y: 128,
            width: 128,
            height: 128,
            properties: properties({ height: 2 }),
          },
        ],
      }),
    );

    expect(placements).toEqual([
      {
        model: "tree",
        position: { x: 2, y: 2, z: 1.5 },
        rotationY: expect.closeTo(-1.570796, 5),
        scale: { x: 1.5, y: 1.5, z: 1.5 },
      },
    ]);
  });

  it("stretches a house to its rectangle, times its scale", () => {
    const { placements } = placeProps(
      mapWith({
        props: [
          {
            type: "house",
            x: 0,
            y: 0,
            width: 384,
            height: 256,
            properties: properties({ scale: 2 }),
          },
        ],
      }),
    );

    expect(placements).toMatchObject([
      { position: { x: 1.5, y: 0, z: 1 }, scale: { x: 6, y: 2, z: 4 } },
    ]);
  });
});

describe("the tiles that stand for props", () => {
  it("become a tree, a tuft, a flower and a rock in the middle of their cells", () => {
    const { placements } = placeProps(
      mapWith({
        decor: [
          [TREE, EMPTY, TUFT],
          [EMPTY, FLOWER, GRASS],
          [ROCK, EMPTY, EMPTY],
        ],
      }),
    );

    const scale = { x: 1, y: 1, z: 1 };
    expect(placements).toMatchObject([
      { model: "tree", position: { x: 0.5, y: 0, z: 0.5 }, scale },
      { model: "tuft", position: { x: 2.5, y: 0, z: 0.5 }, scale },
      { model: "flower", position: { x: 1.5, y: 0, z: 1.5 }, scale },
      { model: "rock", position: { x: 0.5, y: 0, z: 2.5 }, scale },
    ]);
  });

  it("become one house as large as their block of roof, wall and door", () => {
    const roofs = [GRASS, ROOF, ROOF, ROOF, ROOF, ROOF, ROOF, ROOF];
    const walls = [GRASS, WALL, WALL, WALL, WALL, WALL, WALL, WALL];
    const front = [GRASS, WALL, WALL, WALL, DOOR, WALL, WALL, WALL];
    const lawn = roofs.map(() => GRASS);
    const { placements } = placeProps(
      mapWith({
        ground: [lawn, lawn, roofs, roofs, roofs, walls, walls, front],
      }),
    );

    expect(placements).toMatchObject([
      {
        model: "house",
        position: { x: 4.5, y: 0, z: 5 },
        scale: { x: 7, y: 1, z: 6 },
      },
    ]);
  });

  it("become two houses when their blocks touch only at a corner", () => {
    const { placements } = placeProps(
      mapWith({
        ground: [
          [ROOF, GRASS, GRASS],
          [WALL, DOOR, GRASS],
          [GRASS, GRASS, ROOF],
        ],
      }),
    );

    expect(placements).toMatchObject([
      { model: "house", position: { x: 1, z: 1 }, scale: { x: 2, z: 2 } },
      { model: "house", position: { x: 2.5, z: 2.5 }, scale: { x: 1, z: 1 } },
    ]);
  });

  it("become no house when they have no roof, as the walls around a room", () => {
    const { placements } = placeProps(
      mapWith({
        ground: [
          [WALL, WALL, WALL, WALL],
          [WALL, GRASS, GRASS, WALL],
          [WALL, WALL, DOOR, WALL],
        ],
      }),
    );

    expect(placements).toEqual([]);
  });
});

describe("the shipped maps", () => {
  it.each([
    {
      name: "village",
      models: {
        bush: 134,
        tree: 9,
        rock: 4,
        big_tree: 1,
        house: 1,
        tuft: 45,
        flower: 23,
      },
    },
    { name: "woods", models: { tree: 240, bush: 6 } },
    { name: "pebble_beach", models: { rock: 34, sign: 1 } },
  ])("have a model for everything that stands in the $name", (row) => {
    const map = readShippedMap(row.name);

    expect(countModels(map)).toEqual(row.models);
    expect(placeProps(map).unknown).toEqual([]);
  });

  it.each([
    { finished: "fix_bridge", model: "big_tree" },
    { finished: "sleepy_tree", model: "big_tree_awake" },
  ])("show the Big Tree as $model once $finished is done", (row) => {
    const { placements } = placeProps(
      readShippedMap("village"),
      (quest) => quest === row.finished,
    );

    const bigTrees = placements.filter(({ model }) =>
      model.startsWith("big_tree"),
    );
    expect(bigTrees).toMatchObject([
      { model: row.model, position: { x: 13.5, y: 0, z: 22 } },
    ]);
  });

  it("show the bed, table, shelf and rug of the house where the map puts them", () => {
    const furniture = placeProps(readShippedMap("house")).placements.filter(
      ({ model }) => model !== "flower",
    );

    const scale = { x: 1, y: 1, z: 1 };
    expect(furniture).toMatchObject([
      { model: "rug", position: { x: 5.5, y: 0, z: 7 }, scale },
      { model: "bed", position: { x: 1.5, y: 0, z: 3 }, scale },
      { model: "shelf", position: { x: 9, y: 0, z: 2.5 }, scale },
      { model: "table", position: { x: 8, y: 0, z: 5.5 }, scale },
    ]);
  });
});
