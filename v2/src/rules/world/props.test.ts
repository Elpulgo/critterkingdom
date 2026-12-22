import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { type GameMap, parseMap } from "./tilemap";

/** Custom properties as Tiled writes them. */
function props(values: Record<string, unknown>): object[] {
  return Object.entries(values).map(([name, value]) => ({ name, value }));
}

/** A layer of the map that mapWith makes, with these tiles, row by row. */
function tileLayer(name: string, data: number[]): object {
  return { name, type: "tilelayer", width: 3, height: 2, data };
}

/**
 * A map of 3x2 tiles with these layers and one tileset "land": tile 1 is a
 * tree, tile 2 says nothing, and tiles 3, 4 and 5 are 0.5, 2 and -1 high.
 */
function mapWith(...layers: object[]): GameMap {
  return parseMap({
    orientation: "orthogonal",
    infinite: false,
    width: 3,
    height: 2,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [
      {
        firstgid: 1,
        name: "land",
        tilecount: 5,
        tiles: [
          { id: 0, type: "tree" },
          { id: 2, properties: props({ height: 0.5 }) },
          { id: 3, properties: props({ height: 2 }) },
          { id: 4, properties: props({ height: -1 }) },
        ],
      },
    ],
    layers,
  });
}

function propsLayer(...objects: object[]): object {
  return { name: "props", type: "objectgroup", objects };
}

function objectsLayer(...objects: object[]): object {
  return { name: "objects", type: "objectgroup", objects };
}

/** The place and size, in Tiled pixels, of a rectangle that covers one tile. */
const oneTile = { x: 0, y: 0, width: 128, height: 128 };

function rect(minX: number, minY: number, maxX: number, maxY: number): Rect {
  return new Rect(new Vec(minX, minY), new Vec(maxX, maxY));
}

/** What a prop has when the map sets none of its optional properties. */
const plain = {
  rotation: 0,
  scale: 1,
  model: "",
  quest: "",
  spriteBefore: "",
  spriteAfter: "",
};

describe("the props of a map", () => {
  it("are not turned, have their usual size and name no model, unless the map says so", () => {
    const map = mapWith(
      propsLayer(
        { id: 4, type: "table", x: 128, y: 0, width: 256, height: 128 },
        {
          id: 2,
          type: "bed",
          ...oneTile,
          properties: props({ rotation: -90, scale: 1.5, model: "big_bed" }),
        },
      ),
    );

    expect(map.props).toEqual([
      { ...plain, objectId: 4, kind: "table", rect: rect(1, 0, 3, 1) },
      {
        ...plain,
        objectId: 2,
        kind: "bed",
        rect: rect(0, 0, 1, 1),
        rotation: -90,
        scale: 1.5,
        model: "big_bed",
      },
    ]);
  });

  it("are of the kind their tile shows, or of their own type without one", () => {
    const map = mapWith(
      propsLayer(
        { id: 1, type: "bush", gid: 1, ...oneTile, y: 256 },
        { id: 2, type: "bush", gid: 2, ...oneTile, y: 256 },
        { id: 3, type: "rug", ...oneTile },
      ),
    );

    expect(map.props.map(({ kind, rect }) => ({ kind, rect }))).toEqual([
      { kind: "tree", rect: rect(0, 1, 1, 2) },
      { kind: "bush", rect: rect(0, 1, 1, 2) },
      { kind: "rug", rect: rect(0, 0, 1, 1) },
    ]);
  });

  it("carry the quest and both sprites only when they are a quest_prop", () => {
    const properties = props({
      quest: "sleepy_tree",
      sprite_before: "big_tree_asleep",
      sprite_after: "big_tree_awake",
    });
    const map = mapWith(
      propsLayer(
        { id: 1, type: "quest_prop", ...oneTile, properties },
        { id: 2, type: "sign", ...oneTile, properties },
      ),
    );

    expect(map.props).toEqual([
      {
        ...plain,
        objectId: 1,
        kind: "quest_prop",
        rect: rect(0, 0, 1, 1),
        quest: "sleepy_tree",
        spriteBefore: "big_tree_asleep",
        spriteAfter: "big_tree_awake",
      },
      { ...plain, objectId: 2, kind: "sign", rect: rect(0, 0, 1, 1) },
    ]);
  });
});

describe("the height of a cell", () => {
  /** An area over the given Tiled pixels that is height world units high. */
  function area(
    height: number,
    x: number,
    y: number,
    width: number,
    h: number,
  ): object {
    return {
      id: 1,
      type: "height_area",
      x,
      y,
      width,
      height: h,
      properties: props({ height }),
    };
  }

  /** The heights of every cell of a map of 3x2 tiles, row by row. */
  function heights(map: GameMap): number[][] {
    return [0, 1].map((row) => [0, 1, 2].map((col) => map.heightAt(col, row)));
  }

  it("is the largest of its tiles in any layer, and 0 without one that sets it", () => {
    const map = mapWith(
      tileLayer("ground", [3, 4, 3, 2, 0, 5]),
      tileLayer("decor", [4, 3, 0, 1, 0, 2]),
    );

    expect(heights(map)).toEqual([
      [2, 2, 0.5],
      [0, 0, -1],
    ]);
  });

  it("is that of an area over any part of the cell, unless a tile or area there is higher", () => {
    const map = mapWith(
      tileLayer("ground", [0, 4, 3, 0, 0, 0]),
      objectsLayer(
        // Covers the right half of the first column and touches the last one.
        area(1, 64, 0, 192, 128),
        area(3, 256, 0, 128, 64),
        area(-2, 0, 128, 256, 128),
        area(-0.5, 128, 128, 128, 128),
      ),
    );

    expect(heights(map)).toEqual([
      [1, 2, 3],
      [-2, -0.5, 0],
    ]);
  });

  it("is 0 outside the map, also under an area that reaches past its edges", () => {
    const map = mapWith(objectsLayer(area(1, -128, -128, 640, 512)));

    expect(heights(map)).toEqual([
      [1, 1, 1],
      [1, 1, 1],
    ]);
    expect(map.heightAt(-1, 0)).toBe(0);
    expect(map.heightAt(3, 0)).toBe(0);
    expect(map.heightAt(0, -1)).toBe(0);
    expect(map.heightAt(0, 2)).toBe(0);
  });
});

describe("parseMap", () => {
  const prop = (properties: Record<string, unknown>) => ({
    layers: [
      propsLayer({
        id: 21,
        type: "tree",
        ...oneTile,
        properties: props(properties),
      }),
    ],
  });
  const heightArea = (
    properties: Record<string, unknown>,
    size: object = {},
  ) => ({
    layers: [
      objectsLayer({
        id: 31,
        type: "height_area",
        ...oneTile,
        ...size,
        properties: props(properties),
      }),
    ],
  });
  const tile = (properties: Record<string, unknown>) => ({
    tilesets: [
      {
        firstgid: 1,
        name: "land",
        tilecount: 9,
        tiles: [{ id: 7, properties: props(properties) }],
      },
    ],
  });

  it.each<{ name: string; fields: object; want: string }>([
    {
      name: "a prop whose rotation is a text",
      fields: prop({ rotation: "90" }),
      want: 'props object 21 property rotation is "90"; want a finite number',
    },
    {
      name: "a prop whose rotation is too large for a number",
      fields: prop({ rotation: Infinity }),
      want: "props object 21 property rotation is Infinity; want a finite number",
    },
    {
      name: "a prop whose scale is a text",
      fields: prop({ scale: "2" }),
      want: 'props object 21 property scale is "2"; want a finite number',
    },
    {
      name: "a prop whose scale is too large for a number",
      fields: prop({ scale: Infinity }),
      want: "props object 21 property scale is Infinity; want a finite number",
    },
    {
      name: "a prop whose scale is 0",
      fields: prop({ scale: 0 }),
      want: "props object 21 property scale is 0; want a number above 0",
    },
    {
      name: "a prop whose scale is below 0",
      fields: prop({ scale: -1 }),
      want: "props object 21 property scale is -1; want a number above 0",
    },
    {
      name: "a prop whose model is not a text",
      fields: prop({ model: 3 }),
      want: "props object 21 property model is 3; want a string",
    },
    {
      name: "a tile whose height is a text, also when no layer uses it",
      fields: tile({ height: "high" }),
      want: 'tileset "land" tile 7 property height is "high"; want a finite number',
    },
    {
      name: "a tile whose height is too large for a number",
      fields: tile({ height: Infinity }),
      want: 'tileset "land" tile 7 property height is Infinity; want a finite number',
    },
    {
      name: "a height area whose height is a boolean",
      fields: heightArea({ height: true }),
      want: "objects object 31: height_area property height is true; want a finite number",
    },
    {
      name: "a height area without a height",
      fields: heightArea({}),
      want: "objects object 31: height_area has no number property height",
    },
    {
      name: "a height area without width",
      fields: heightArea({ height: 1 }, { width: 0 }),
      want: "objects object 31: height_area has size 0x1; want a rectangle with positive width and height",
    },
    {
      name: "a height area that is not high on the floor plan",
      fields: heightArea({ height: 1 }, { height: 0 }),
      want: "objects object 31: height_area has size 1x0; want a rectangle with positive width and height",
    },
  ])("rejects $name", ({ fields, want }) => {
    expect(() =>
      parseMap({
        orientation: "orthogonal",
        infinite: false,
        width: 3,
        height: 2,
        tilewidth: 128,
        tileheight: 128,
        ...fields,
      }),
    ).toThrow(want);
  });
});
