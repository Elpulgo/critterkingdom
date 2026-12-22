import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { MapObject, parseMap, Properties } from "./tilemap";

/** A 1x1 map with one tileset of two tiles, with other fields on top. */
function mapJson(fields: object = {}): object {
  return {
    orientation: "orthogonal",
    infinite: false,
    width: 1,
    height: 1,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [{ firstgid: 1, name: "t", tilecount: 2 }],
    layers: [],
    ...fields,
  };
}

/** The ground layer of a 1x1 map, with other fields on top. */
function groundLayer(fields: object = {}): object {
  return {
    name: "ground",
    type: "tilelayer",
    width: 1,
    height: 1,
    data: [1],
    ...fields,
  };
}

describe("parseMap", () => {
  it("loads layers, objects, properties and tilesets with positions in tiles", () => {
    const map = parseMap({
      orientation: "orthogonal",
      infinite: false,
      width: 3,
      height: 2,
      tilewidth: 128,
      tileheight: 128,
      properties: [
        { name: "biome", type: "string", value: "meadow" },
        { name: "dark", type: "bool", value: false },
        { name: "wind", type: "float", value: 1.5 },
      ],
      tilesets: [
        {
          firstgid: 1,
          name: "terrain",
          tilecount: 4,
          tiles: [
            { id: 0, type: "grass" },
            { id: 1, class: "path" },
          ],
        },
      ],
      layers: [
        {
          name: "ground",
          type: "tilelayer",
          width: 3,
          height: 2,
          data: [1, 2, 1, 0, 1, 2147483650],
          properties: [{ name: "season", type: "string", value: "spring" }],
        },
        {
          name: "objects",
          type: "objectgroup",
          objects: [
            {
              id: 7,
              name: "start",
              type: "player_spawn",
              x: 256,
              y: 384,
              width: 0,
              height: 0,
              point: true,
              properties: [{ name: "facing", type: "string", value: "down" }],
            },
            {
              id: 8,
              name: "pond_zone",
              class: "spawn_zone",
              x: 256,
              y: 384,
              width: 128,
              height: 64,
              properties: [
                { name: "habitat", type: "string", value: "pond" },
                { name: "max", type: "int", value: 3 },
                { name: "night", type: "bool", value: true },
              ],
            },
          ],
        },
        {
          name: "props",
          type: "objectgroup",
          objects: [
            {
              id: 9,
              name: "oak",
              type: "tree",
              gid: 2147483651,
              x: 128,
              y: 256,
              width: 128,
              height: 128,
            },
          ],
        },
      ],
    });

    expect(map).toMatchObject({ cols: 3, rows: 2, tileSize: 1 });
    expect(map.properties.text("biome")).toBe("meadow");
    expect(map.properties.flag("dark")).toBe(false);
    expect(map.properties.number("wind")).toBe(1.5);
    expect(map.tile(1)?.type).toBe("grass");
    expect(map.tile(2)?.type).toBe("path");

    const ground = map.tileLayer("ground");
    expect(ground?.gids).toEqual([1, 2, 1, 0, 1, 2]);
    expect(ground?.at(2, 1)).toBe(2);
    expect(ground?.at(4, 0)).toBe(0);
    expect(ground?.properties.text("season")).toBe("spring");
    expect(map.tileLayer("decor")).toBeUndefined();

    expect(map.objectLayer("objects")?.objects).toEqual([
      new MapObject({
        id: 7,
        name: "start",
        type: "player_spawn",
        x: 2,
        y: 3,
        w: 0,
        h: 0,
        gid: 0,
        point: true,
        properties: new Properties([["facing", "down"]]),
      }),
      new MapObject({
        id: 8,
        name: "pond_zone",
        type: "spawn_zone",
        x: 2,
        y: 3,
        w: 1,
        h: 0.5,
        gid: 0,
        point: false,
        properties: new Properties([
          ["habitat", "pond"],
          ["max", 3],
          ["night", true],
        ]),
      }),
    ]);
    expect(map.objectLayer("props")?.objects).toEqual([
      new MapObject({
        id: 9,
        name: "oak",
        type: "tree",
        x: 1,
        y: 2,
        w: 1,
        h: 1,
        gid: 3,
        point: false,
        properties: new Properties(),
      }),
    ]);
  });

  it.each([
    {
      name: "all of them set",
      properties: [
        { name: "music", type: "string", value: "cave_drips" },
        { name: "biome", type: "string", value: "cave" },
        { name: "dark", type: "bool", value: true },
      ],
      want: { music: "cave_drips", biome: "cave", dark: true },
    },
    {
      name: "none of them set",
      properties: [],
      want: { music: "", biome: "", dark: false },
    },
  ])("keeps music, biome and dark: $name", ({ properties, want }) => {
    expect(parseMap(mapJson({ properties }))).toMatchObject(want);
  });

  it.each([
    { property: "music", value: 3, want: '"music" is a number (3)' },
    { property: "biome", value: true, want: '"biome" is a boolean (true)' },
    { property: "dark", value: "yes", want: '"dark" is a string ("yes")' },
  ])(
    "rejects a $property that is $value",
    ({ property: name, value, want }) => {
      const json = mapJson({ properties: [{ name, value }] });

      expect(() => parseMap(json)).toThrow(want);
    },
  );

  it.each<{ name: string; json: unknown; want: string }>([
    { name: "a file that holds no map", json: [], want: "want an object" },
    {
      name: "a map that is not orthogonal",
      json: mapJson({ orientation: "isometric" }),
      want: 'unsupported map orientation "isometric": want orthogonal',
    },
    {
      name: "an infinite map",
      json: mapJson({ infinite: true }),
      want: "infinite maps are not supported",
    },
    {
      name: "a tile size other than 128",
      json: mapJson({ tilewidth: 16, tileheight: 16 }),
      want: "unsupported tile size 16x16: want 128x128",
    },
    {
      name: "a map without a size",
      json: mapJson({ width: 0 }),
      want: "invalid map dimensions 0x1",
    },
    {
      name: "an external tileset",
      json: mapJson({
        tilesets: [{ firstgid: 1, source: "outdoor.tsj", tilecount: 1 }],
      }),
      want: "is external (outdoor.tsj): turn on Embed Tilesets",
    },
    {
      name: "a tileset without a first gid",
      json: mapJson({ tilesets: [{ name: "t", tilecount: 1 }] }),
      want: 'tileset "t" has invalid firstgid 0 or tilecount 1',
    },
    {
      name: "a tileset without tiles",
      json: mapJson({ tilesets: [{ name: "t", firstgid: 1, tilecount: 0 }] }),
      want: 'tileset "t" has invalid firstgid 1 or tilecount 0',
    },
    {
      name: "encoded layer data",
      json: mapJson({
        layers: [groundLayer({ encoding: "base64", data: "AQAAAA==" })],
      }),
      want: 'layer "ground" uses encoding "base64" / compression "": use CSV',
    },
    {
      name: "compressed layer data",
      json: mapJson({
        layers: [groundLayer({ compression: "zlib", data: "AQAAAA==" })],
      }),
      want: 'layer "ground" uses encoding "" / compression "zlib": use CSV',
    },
    {
      name: "an unknown layer name",
      json: mapJson({ layers: [groundLayer({ name: "sky" })] }),
      want: 'layer "sky" of type "tilelayer" is not allowed',
    },
    {
      name: "a known layer of the wrong type",
      json: mapJson({
        layers: [{ name: "ground", type: "objectgroup", objects: [] }],
      }),
      want: 'layer "ground" of type "objectgroup" is not allowed',
    },
    {
      name: "a layer that is there twice",
      json: mapJson({ layers: [groundLayer(), groundLayer()] }),
      want: 'duplicate layer "ground"',
    },
    {
      name: "layer data that does not fill the layer",
      json: mapJson({
        width: 2,
        height: 2,
        layers: [groundLayer({ width: 2, height: 2, data: [1, 1, 1] })],
      }),
      want: 'layer "ground" has 3 gids for 2x2 (map is 2x2)',
    },
    {
      name: "a layer of another size than the map",
      json: mapJson({ layers: [groundLayer({ width: 2, data: [1, 1] })] }),
      want: 'layer "ground" has 2 gids for 2x1 (map is 1x1)',
    },
    {
      name: "a cell whose gid is in no tileset",
      json: mapJson({ layers: [groundLayer({ data: [5] })] }),
      want: 'layer "ground" cell 0 has gid 5 not in any tileset',
    },
    {
      name: "a cell that holds no gid",
      json: mapJson({ layers: [groundLayer({ data: ["1"] })] }),
      want: 'layer "ground" cell 0: gid is a string',
    },
    {
      name: "an object whose gid is in no tileset",
      json: mapJson({
        layers: [
          { name: "props", type: "objectgroup", objects: [{ id: 9, gid: 5 }] },
        ],
      }),
      want: 'layer "props" object 9 has gid 5 not in any tileset',
    },
  ])("rejects $name", ({ json, want }) => {
    expect(() => parseMap(json)).toThrow(want);
  });
});

describe("GameMap.tile", () => {
  it("finds a gid's tile across several tilesets and ignores flip bits", () => {
    const map = parseMap(
      mapJson({
        tilesets: [
          {
            firstgid: 5,
            name: "water",
            tilecount: 3,
            tiles: [
              {
                id: 1,
                type: "water_1",
                properties: [{ name: "swimmable", type: "bool", value: true }],
                animation: [
                  { tileid: 1, duration: 250 },
                  { tileid: 2, duration: 300 },
                ],
              },
            ],
          },
          {
            firstgid: 1,
            name: "ground",
            tilecount: 4,
            tiles: [{ id: 0, type: "grass" }],
          },
        ],
      }),
    );
    const water = {
      type: "water_1",
      properties: new Properties([["swimmable", true]]),
      animation: [
        { tileId: 1, durationMs: 250 },
        { tileId: 2, durationMs: 300 },
      ],
    };

    expect(map.tilesets.map((tileset) => tileset.name)).toEqual([
      "ground",
      "water",
    ]);
    expect(map.tile(6)).toEqual(water);
    expect(map.tile(0xe0000006)).toEqual(water);
    // The first tileset has 4 tiles, but says nothing about its second one.
    expect(map.tile(2)).toEqual({
      type: "",
      properties: new Properties(),
      animation: [],
    });
    expect(map.tile(0)).toBeUndefined();
    expect(map.tile(8)).toBeUndefined();
  });
});

describe("MapObject.rect", () => {
  it.each([
    {
      name: "a plain object below its top left corner",
      size: { w: 1, h: 0.5, gid: 0 },
      want: new Rect(new Vec(2, 3), new Vec(3, 3.5)),
    },
    {
      name: "a tile object above its bottom left corner",
      size: { w: 1, h: 1.5, gid: 5 },
      want: new Rect(new Vec(2, 1.5), new Vec(3, 3)),
    },
  ])("places $name", ({ size, want }) => {
    const object = new MapObject({
      id: 1,
      name: "",
      type: "",
      x: 2,
      y: 3,
      point: false,
      properties: new Properties(),
      ...size,
    });

    expect(object.rect()).toEqual(want);
  });
});
