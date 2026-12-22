import { describe, expect, it } from "vitest";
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

/** An object that covers exactly one cell. */
function piece(
  id: number,
  type: string,
  col: number,
  row: number,
  properties: Record<string, unknown> = {},
): object {
  return {
    id,
    type,
    x: col * 128,
    y: row * 128,
    width: 128,
    height: 128,
    properties: props(properties),
  };
}

describe("the puzzle pieces of a map", () => {
  it("carry their cells, puzzle, order, colour, contents and key, in layer order", () => {
    const map = mapWith(
      piece(1, "push_block", 0, 0, { puzzle: "gate" }),
      piece(2, "flower_switch", 1, 0, { puzzle: "gate" }),
      piece(3, "mushroom", 2, 0, {
        puzzle: "shrooms",
        order: 2,
        colour: "blue",
      }),
      piece(4, "mushroom", 3, 0, {
        puzzle: "shrooms",
        order: 1,
        colour: "red",
      }),
      piece(5, "painting", 4, 0, { puzzle: "shrooms" }),
      {
        id: 20,
        type: "npc",
        x: 640,
        y: 0,
        point: true,
        properties: props({ id: "baker_badger" }),
      },
      piece(6, "step_tile", 0, 1, { puzzle: "steps", order: 1 }),
      {
        id: 7,
        type: "pot",
        x: 192,
        y: 192,
        point: true,
        properties: props({ holds: "key" }),
      },
      {
        id: 8,
        type: "door",
        x: 256,
        y: 128,
        width: 256,
        height: 128,
        properties: props({ puzzle: "gate" }),
      },
      piece(9, "door", 5, 3, { key: true }),
      // Lies over four cells, with its centre at (4.25, 1.59).
      { id: 10, type: "pot", x: 480, y: 140, width: 128, height: 128 },
    );

    const none = { puzzle: "", order: 0, colour: "", holds: "", key: false };
    const at = (col: number, row: number) => ({
      min: { col, row },
      max: { col, row },
    });
    expect(map.puzzles).toEqual([
      {
        ...none,
        objectId: 1,
        kind: "push_block",
        ...at(0, 0),
        puzzle: "gate",
      },
      {
        ...none,
        objectId: 2,
        kind: "flower_switch",
        ...at(1, 0),
        puzzle: "gate",
      },
      {
        ...none,
        objectId: 3,
        kind: "mushroom",
        ...at(2, 0),
        puzzle: "shrooms",
        order: 2,
        colour: "blue",
      },
      {
        ...none,
        objectId: 4,
        kind: "mushroom",
        ...at(3, 0),
        puzzle: "shrooms",
        order: 1,
        colour: "red",
      },
      {
        ...none,
        objectId: 5,
        kind: "painting",
        ...at(4, 0),
        puzzle: "shrooms",
      },
      {
        ...none,
        objectId: 6,
        kind: "step_tile",
        ...at(0, 1),
        puzzle: "steps",
        order: 1,
      },
      { ...none, objectId: 7, kind: "pot", ...at(1, 1), holds: "key" },
      {
        ...none,
        objectId: 8,
        kind: "door",
        min: { col: 2, row: 1 },
        max: { col: 3, row: 1 },
        puzzle: "gate",
      },
      { ...none, objectId: 9, kind: "door", ...at(5, 3), key: true },
      { ...none, objectId: 10, kind: "pot", ...at(4, 1) },
    ]);
  });

  it("may share a cell when the critter can walk over all but one of them", () => {
    const map = mapWith(
      piece(1, "flower_switch", 1, 1, { puzzle: "gate" }),
      piece(2, "push_block", 1, 1, { puzzle: "gate" }),
      piece(3, "step_tile", 2, 1, { puzzle: "steps", order: 1 }),
      piece(4, "pot", 2, 1),
      piece(5, "mushroom", 3, 1, {
        puzzle: "shrooms",
        order: 1,
        colour: "red",
      }),
      piece(6, "painting", 3, 1, { puzzle: "shrooms" }),
    );

    expect(map.puzzles).toHaveLength(6);
  });
});

describe("parseMap", () => {
  it.each<{ name: string; objects: object[]; want: string }>([
    {
      name: "a switch without a puzzle",
      objects: [piece(31, "flower_switch", 1, 1)],
      want: "objects object 31: flower_switch has no string property puzzle",
    },
    {
      name: "a mushroom without a puzzle",
      objects: [piece(31, "mushroom", 1, 1, { order: 1, colour: "red" })],
      want: "objects object 31: mushroom has no string property puzzle",
    },
    {
      name: "a painting without a puzzle",
      objects: [piece(31, "painting", 1, 1)],
      want: "objects object 31: painting has no string property puzzle",
    },
    {
      name: "a step tile without a puzzle",
      objects: [piece(31, "step_tile", 1, 1, { order: 1 })],
      want: "objects object 31: step_tile has no string property puzzle",
    },
    {
      name: "a mushroom without an order",
      objects: [piece(31, "mushroom", 1, 1, { puzzle: "p", colour: "red" })],
      want: "objects object 31: mushroom property order is undefined; want a whole number of at least 1",
    },
    ...[
      { order: 0, shown: "0" },
      { order: 1.5, shown: "1.5" },
      { order: "1", shown: '"1"' },
    ].map(({ order, shown }) => ({
      name: `a step tile with order ${shown}`,
      objects: [piece(31, "step_tile", 1, 1, { puzzle: "p", order })],
      want: `objects object 31: step_tile property order is ${shown}; want a whole number of at least 1`,
    })),
    {
      name: "an order that is used twice in one puzzle",
      objects: [
        piece(31, "step_tile", 1, 1, { puzzle: "p", order: 1 }),
        piece(32, "step_tile", 2, 1, { puzzle: "p", order: 1 }),
      ],
      want: 'objects object 32: order 1 in puzzle "p" is already used by object 31',
    },
    {
      name: "an order that skips a number",
      objects: [
        piece(31, "step_tile", 1, 1, { puzzle: "p", order: 1 }),
        piece(32, "step_tile", 2, 1, { puzzle: "p", order: 3 }),
      ],
      want: 'objects object 32: step_tile has order 3 but puzzle "p" has 2 pieces; want orders 1..2 without gaps',
    },
    {
      name: "a mushroom without a colour",
      objects: [piece(31, "mushroom", 1, 1, { puzzle: "p", order: 1 })],
      want: 'objects object 31: mushroom property colour is ""; want red, blue, yellow, green or purple',
    },
    {
      name: "a mushroom of an unknown colour",
      objects: [
        piece(31, "mushroom", 1, 1, { puzzle: "p", order: 1, colour: "pink" }),
      ],
      want: 'objects object 31: mushroom property colour is "pink"; want red, blue, yellow, green or purple',
    },
    {
      name: "a mushroom colour that is used twice in one puzzle",
      objects: [
        piece(31, "mushroom", 1, 1, { puzzle: "p", order: 1, colour: "red" }),
        piece(32, "mushroom", 2, 1, { puzzle: "p", order: 2, colour: "red" }),
      ],
      want: 'objects object 32: colour "red" in puzzle "p" is already used by object 31',
    },
    {
      name: "a puzzle that mixes a switch and a step tile",
      objects: [
        piece(31, "flower_switch", 1, 1, { puzzle: "p" }),
        piece(32, "step_tile", 2, 1, { puzzle: "p", order: 1 }),
      ],
      want: 'objects object 32: step_tile in puzzle "p", which object 31 already makes a flower_switch puzzle; one puzzle holds one kind of solving piece',
    },
    {
      name: "a puzzle that mixes a mushroom and a switch",
      objects: [
        piece(31, "mushroom", 1, 1, { puzzle: "p", order: 1, colour: "red" }),
        piece(32, "flower_switch", 2, 1, { puzzle: "p" }),
      ],
      want: 'objects object 32: flower_switch in puzzle "p", which object 31 already makes a mushroom puzzle; one puzzle holds one kind of solving piece',
    },
    {
      name: "a push block whose puzzle has no switch",
      objects: [
        piece(31, "step_tile", 1, 1, { puzzle: "p", order: 1 }),
        piece(32, "push_block", 2, 1, { puzzle: "p" }),
      ],
      want: 'objects object 32: push_block puzzle "p" has no flower_switch',
    },
    {
      name: "a push block whose puzzle has no other pieces",
      objects: [piece(31, "push_block", 1, 1, { puzzle: "nowhere" })],
      want: 'objects object 31: push_block puzzle "nowhere" has no flower_switch',
    },
    {
      name: "a painting whose puzzle has no mushroom",
      objects: [
        piece(31, "step_tile", 1, 1, { puzzle: "p", order: 1 }),
        piece(32, "painting", 2, 1, { puzzle: "p" }),
      ],
      want: 'objects object 32: painting puzzle "p" has no mushroom',
    },
    {
      name: "a door without an area",
      objects: [
        {
          id: 31,
          type: "door",
          x: 128,
          y: 128,
          point: true,
          properties: props({ key: true }),
        },
      ],
      want: "objects object 31: door has size 0x0; want a rectangle with positive width and height",
    },
    {
      name: "a door with both a key and a puzzle",
      objects: [
        piece(31, "flower_switch", 1, 1, { puzzle: "p" }),
        piece(32, "door", 2, 1, { key: true, puzzle: "p" }),
      ],
      want: "objects object 32: door needs exactly one of bool property key = true or string property puzzle",
    },
    {
      name: "a door with neither a key nor a puzzle",
      objects: [piece(31, "door", 2, 1)],
      want: "objects object 31: door needs exactly one of bool property key = true or string property puzzle",
    },
    {
      name: "a door whose key is false and that has no puzzle",
      objects: [piece(31, "door", 2, 1, { key: false })],
      want: "objects object 31: door needs exactly one of bool property key = true or string property puzzle",
    },
    {
      name: "a door whose puzzle nothing solves",
      objects: [
        piece(31, "push_block", 1, 1),
        piece(32, "door", 2, 1, { puzzle: "p" }),
      ],
      want: 'objects object 32: door puzzle "p" has no flower_switch, mushroom or step_tile',
    },
    {
      name: "a push block and a pot on one cell",
      objects: [piece(31, "push_block", 1, 1), piece(32, "pot", 1, 1)],
      want: "objects object 32: pot on cell (1,1), where object 31 already stands; two solid pieces cannot share a cell",
    },
    {
      name: "a door that covers a mushroom",
      objects: [
        piece(31, "mushroom", 3, 2, { puzzle: "p", order: 1, colour: "red" }),
        {
          id: 32,
          type: "door",
          x: 256,
          y: 256,
          width: 256,
          height: 128,
          properties: props({ puzzle: "p" }),
        },
      ],
      want: "objects object 32: door on cell (3,2), where object 31 already stands; two solid pieces cannot share a cell",
    },
    {
      name: "a pot right of the map",
      objects: [piece(31, "pot", 6, 1)],
      want: "objects object 31: pot covers cells (6,1)..(6,1); want it inside the map's 6x4 cells",
    },
    {
      name: "a step tile above the map",
      objects: [piece(31, "step_tile", 1, -1, { puzzle: "p", order: 1 })],
      want: "objects object 31: step_tile covers cells (1,-1)..(1,-1); want it inside the map's 6x4 cells",
    },
    {
      name: "a pot left of the map",
      objects: [piece(31, "pot", -1, 1)],
      want: "objects object 31: pot covers cells (-1,1)..(-1,1); want it inside the map's 6x4 cells",
    },
    {
      name: "a door that reaches past the bottom of the map",
      objects: [
        {
          id: 31,
          type: "door",
          x: 128,
          y: 384,
          width: 128,
          height: 256,
          properties: props({ key: true }),
        },
      ],
      want: "objects object 31: door covers cells (1,3)..(1,4); want it inside the map's 6x4 cells",
    },
    {
      name: "shallow water without an area",
      objects: [{ id: 31, type: "shallow_water", x: 128, y: 128, point: true }],
      want: "objects object 31: shallow_water has size 0x0; want a rectangle with positive width and height",
    },
    {
      name: "shallow water without width",
      objects: [
        {
          id: 31,
          type: "shallow_water",
          x: 128,
          y: 128,
          width: 0,
          height: 128,
        },
      ],
      want: "objects object 31: shallow_water has size 0x1; want a rectangle with positive width and height",
    },
    {
      name: "a bramble right of the map",
      objects: [piece(31, "bramble", 6, 1)],
      want: "objects object 31: bramble covers cells (6,1)..(6,1); want it inside the map's 6x4 cells",
    },
    {
      name: "shallow water that reaches past the bottom of the map",
      objects: [
        {
          id: 31,
          type: "shallow_water",
          x: 128,
          y: 384,
          width: 128,
          height: 256,
        },
      ],
      want: "objects object 31: shallow_water covers cells (1,3)..(1,4); want it inside the map's 6x4 cells",
    },
    {
      name: "a bramble on a push block",
      objects: [piece(31, "push_block", 1, 1), piece(32, "bramble", 1, 1)],
      want: "objects object 32: bramble on cell (1,1), where object 31 already stands; two solid pieces cannot share a cell",
    },
    {
      name: "shallow water that covers a pot",
      objects: [
        piece(31, "pot", 2, 1),
        {
          id: 32,
          type: "shallow_water",
          x: 128,
          y: 128,
          width: 256,
          height: 128,
        },
      ],
      want: "objects object 32: shallow_water on cell (2,1), where object 31 already stands; two solid pieces cannot share a cell",
    },
    {
      name: "a bramble in shallow water",
      objects: [
        {
          id: 31,
          type: "shallow_water",
          x: 128,
          y: 128,
          width: 256,
          height: 128,
        },
        piece(32, "bramble", 2, 1),
      ],
      want: "objects object 32: bramble on cell (2,1), where object 31 already stands; two solid pieces cannot share a cell",
    },
  ])("rejects $name", ({ objects, want }) => {
    expect(() => mapWith(...objects)).toThrow(want);
  });
});
