import { describe, expect, it } from "vitest";
import { type GameMap, parseMap } from "../../rules/world/tilemap";
import { buildTerrain, type TerrainMesh } from "./terrain";

const TILES = [
  { type: "grass" },
  { type: "path" },
  { type: "water_2" },
  { type: "roof" },
  { type: "wall" },
  { type: "door" },
  { type: "sand" },
  { type: "floor" },
  { type: "moon_dust" },
  { type: "" },
  { type: "grass", height: 1 },
  { type: "grass", height: 2 },
];
const [
  GRASS,
  PATH,
  WATER,
  ROOF,
  WALL,
  DOOR,
  SAND,
  FLOOR,
  UNMAPPED,
  UNTYPED,
  HIGH_1,
  HIGH_2,
] = TILES.map((_, id) => id + 1);
const EMPTY = 0;

/** A map with these ground tiles, and objects on its objects layer. */
function groundMap(rows: number[][], objects: object[] = []): GameMap {
  const size = { width: rows[0].length, height: rows.length };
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
        tiles: TILES.map(({ type, height }, id) => ({
          id,
          type,
          properties: height ? [{ name: "height", value: height }] : [],
        })),
      },
    ],
    layers: [
      { name: "ground", type: "tilelayer", ...size, data: rows.flat() },
      { name: "objects", type: "objectgroup", objects },
    ],
  });
}

type Point = number[];

/**
 * The quads of a mesh, each as its lowest and highest corner and the way it
 * looks. Fails when a triangle's corners go round the other way than its
 * normal says, because three.js would not draw it from the front.
 */
function quads(
  mesh: TerrainMesh | undefined,
): { min: Point; max: Point; normal: Point }[] {
  const { positions, normals, indices } = mesh ?? {
    positions: [],
    normals: [],
    indices: [],
  };
  const vertex = (values: readonly number[], index: number): Point =>
    values.slice(index * 3, index * 3 + 3);
  const found = [];
  for (let i = 0; i < indices.length; i += 6) {
    const six = indices.slice(i, i + 6);
    const corners = six.map((index) => vertex(positions, index));
    const normal = vertex(normals, six[0]);
    for (const index of six) {
      expect(vertex(normals, index)).toEqual(normal);
    }
    expect(windingNormal(corners.slice(0, 3))).toEqual(normal);
    expect(windingNormal(corners.slice(3, 6))).toEqual(normal);
    found.push({
      min: [0, 1, 2].map((axis) => Math.min(...corners.map((c) => c[axis]))),
      max: [0, 1, 2].map((axis) => Math.max(...corners.map((c) => c[axis]))),
      normal,
    });
  }
  return found;
}

/** The way a triangle looks when its corners go anticlockwise. */
function windingNormal([a, b, c]: Point[]): Point {
  const [ux, uy, uz] = b.map((value, axis) => value - a[axis]);
  const [vx, vy, vz] = c.map((value, axis) => value - a[axis]);
  const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  // Adding 0 turns -0 into 0, which toEqual tells apart.
  return cross.map((value) => value / Math.hypot(...cross) + 0);
}

describe("buildTerrain", () => {
  it("lays flat ground at height 0, merged per material and without walls", () => {
    const terrain = buildTerrain(groundMap([[GRASS, PATH]]));

    expect([...terrain.keys()]).toEqual(["grass", "path"]);
    expect(quads(terrain.get("grass"))).toEqual([
      { min: [0, 0, 0], max: [1, 0, 1], normal: [0, 1, 0] },
    ]);
    expect(quads(terrain.get("path"))).toEqual([
      { min: [1, 0, 0], max: [2, 0, 1], normal: [0, 1, 0] },
    ]);
  });

  it.each([
    { type: "water_2", tile: WATER, material: "water" },
    { type: "roof", tile: ROOF, material: "path" },
    { type: "wall", tile: WALL, material: "wall" },
    { type: "door", tile: DOOR, material: "path" },
    { type: "sand", tile: SAND, material: "sand" },
    { type: "floor", tile: FLOOR, material: "floor" },
    { type: "moon_dust", tile: UNMAPPED, material: "grass" },
    { type: "no type", tile: UNTYPED, material: "grass" },
  ])("draws the ground under $type as $material", ({ tile, material }) => {
    expect([...buildTerrain(groundMap([[tile]])).keys()]).toEqual([material]);
  });

  it("raises a cell's top and closes its four sides with cliffs", () => {
    const terrain = buildTerrain(
      groundMap([
        [GRASS, GRASS, GRASS],
        [GRASS, HIGH_2, GRASS],
        [GRASS, GRASS, GRASS],
      ]),
    );

    const tops = quads(terrain.get("grass"));
    expect(tops).toHaveLength(9);
    expect(tops.filter(({ max }) => max[1] !== 0)).toEqual([
      { min: [1, 2, 1], max: [2, 2, 2], normal: [0, 1, 0] },
    ]);
    const walls = quads(terrain.get("cliff"));
    expect(walls).toHaveLength(4);
    expect(walls).toEqual(
      expect.arrayContaining([
        { min: [1, 0, 2], max: [2, 2, 2], normal: [0, 0, 1] },
        { min: [2, 0, 1], max: [2, 2, 2], normal: [1, 0, 0] },
        { min: [1, 0, 1], max: [2, 2, 1], normal: [0, 0, -1] },
        { min: [1, 0, 1], max: [1, 2, 2], normal: [-1, 0, 0] },
      ]),
    );
  });

  it("puts one wall in a step between two heights, and none between equal ones", () => {
    const terrain = buildTerrain(groundMap([[HIGH_1, HIGH_2, HIGH_2]]));

    const inside = quads(terrain.get("cliff")).filter(
      ({ min, max }) => min[0] === max[0] && min[0] > 0 && min[0] < 3,
    );
    expect(inside).toEqual([
      { min: [1, 1, 0], max: [1, 2, 1], normal: [-1, 0, 0] },
    ]);
  });

  it("closes a raised cell on the map's edge down to the ground plane", () => {
    const terrain = buildTerrain(groundMap([[HIGH_1, GRASS]]));

    expect(quads(terrain.get("cliff"))).toContainEqual({
      min: [0, 0, 0],
      max: [0, 1, 1],
      normal: [-1, 0, 0],
    });
  });

  it("stands a wall one unit above the cave floor beside it, with a side facing the floor", () => {
    const terrain = buildTerrain(groundMap([[WALL, WALL, FLOOR]]));

    expect([...terrain.keys()]).toEqual(["wall", "floor"]);
    const walls = quads(terrain.get("wall"));
    expect(walls.filter(({ normal }) => normal[1] === 1)).toEqual([
      { min: [0, 1, 0], max: [1, 1, 1], normal: [0, 1, 0] },
      { min: [1, 1, 0], max: [2, 1, 1], normal: [0, 1, 0] },
    ]);
    // Only the wall next to the floor has a side that way.
    expect(walls.filter(({ normal }) => normal[0] === 1)).toEqual([
      { min: [2, 0, 0], max: [2, 1, 1], normal: [1, 0, 0] },
    ]);
    expect(quads(terrain.get("floor"))).toEqual([
      { min: [2, 0, 0], max: [3, 0, 1], normal: [0, 1, 0] },
    ]);
  });

  it.each([
    { mapHeight: 0.5, top: 1 },
    { mapHeight: 2, top: 2 },
  ])(
    "gives a wall where the map's height is $mapHeight a top at $top, the higher of the two",
    ({ mapHeight, top }) => {
      const heightArea = {
        id: 1,
        type: "height_area",
        x: 0,
        y: 0,
        width: 128,
        height: 128,
        properties: [{ name: "height", value: mapHeight }],
      };
      const terrain = buildTerrain(groundMap([[WALL, FLOOR]], [heightArea]));

      expect(quads(terrain.get("wall"))).toContainEqual({
        min: [0, top, 0],
        max: [1, top, 1],
        normal: [0, 1, 0],
      });
    },
  );

  it("keeps the walls under a roof flat, because a house model stands there", () => {
    const terrain = buildTerrain(
      groundMap([
        [ROOF, ROOF, GRASS],
        [WALL, DOOR, GRASS],
        [WALL, WALL, GRASS],
      ]),
    );

    expect([...terrain.keys()].sort()).toEqual(["grass", "path"]);
    const house = quads(terrain.get("path"));
    expect(house).toHaveLength(6);
    expect(house.filter(({ max }) => max[1] !== 0)).toEqual([]);
  });

  it("leaves a hole where the ground is empty", () => {
    const terrain = buildTerrain(groundMap([[GRASS, EMPTY, GRASS]]));

    expect(quads(terrain.get("grass"))).toEqual([
      { min: [0, 0, 0], max: [1, 0, 1], normal: [0, 1, 0] },
      { min: [2, 0, 0], max: [3, 0, 1], normal: [0, 1, 0] },
    ]);
  });

  it("closes raised ground next to a hole, even when a height area covers both", () => {
    const heightArea = {
      id: 1,
      type: "height_area",
      x: 0,
      y: 0,
      width: 256,
      height: 128,
      properties: [{ name: "height", value: 2 }],
    };
    const terrain = buildTerrain(groundMap([[GRASS, EMPTY]], [heightArea]));

    const walls = quads(terrain.get("cliff"));
    expect(walls).toHaveLength(4);
    expect(walls).toContainEqual({
      min: [1, 0, 0],
      max: [1, 2, 1],
      normal: [1, 0, 0],
    });
  });
});
