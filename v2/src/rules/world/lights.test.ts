import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseSpecies } from "../critter/species";
import { Vec } from "../geom/geom";
import { createBoard } from "./board";
import { activeLights, lightSources, MAX_LIGHTS } from "./lights";
import { type GameMap, parseMap } from "./tilemap";

/** A mushroom on the cell (col, row), at this place in the order of its puzzle. */
interface Mushroom {
  readonly cell: [col: number, row: number];
  readonly colour: string;
  readonly order: number;
}

/** An open map of 10 x 5 cells whose mushrooms, with ids from 1, are one puzzle. */
function cave(dark: boolean, mushrooms: Mushroom[]): GameMap {
  return parseMap({
    width: 10,
    height: 5,
    orientation: "orthogonal",
    infinite: false,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [],
    properties: [{ name: "dark", type: "bool", value: dark }],
    layers: [
      {
        name: "objects",
        type: "objectgroup",
        objects: mushrooms.map(({ cell: [col, row], colour, order }, i) => ({
          id: i + 1,
          type: "mushroom",
          x: col * 128,
          y: row * 128,
          width: 128,
          height: 128,
          properties: [
            { name: "puzzle", value: "shrooms" },
            { name: "order", value: order },
            { name: "colour", value: colour },
          ],
        })),
      },
    ],
  });
}

const shipped = parseSpecies(
  JSON.parse(
    await readFile(
      new URL("../../../../assets/critters.json", import.meta.url),
      "utf8",
    ),
  ),
);

const critter = new Vec(4.5, 1.5);
const lantern = { pos: critter, radius: 3.5, color: "lantern" };

describe("the light sources of a map", () => {
  const mushrooms: Mushroom[] = [
    { cell: [1, 1], colour: "blue", order: 2 },
    { cell: [3, 1], colour: "yellow", order: 3 },
    { cell: [6, 2], colour: "red", order: 1 },
  ];

  it("a map that is not dark has none, not even from a lit mushroom", () => {
    const map = cave(false, mushrooms);
    const board = createBoard(map, { solved: ["shrooms"] });

    expect(lightSources(map, critter, board)).toEqual([]);
  });

  it("a dark map has the critter's, and one for each mushroom once it is lit", () => {
    const map = cave(true, mushrooms);
    const board = createBoard(map);
    expect(lightSources(map, critter, board)).toEqual([lantern]);

    board.light(3);
    board.light(1);

    expect(lightSources(map, critter, board)).toEqual([
      lantern,
      { pos: new Vec(1.5, 1.5), radius: 2.5, color: "blue" },
      { pos: new Vec(6.5, 2.5), radius: 2.5, color: "red" },
    ]);
  });
});

describe("the light over a boss", () => {
  const five: Mushroom[] = [
    { cell: [4, 3], colour: "yellow", order: 1 },
    { cell: [5, 1], colour: "green", order: 2 },
    { cell: [3, 1], colour: "red", order: 3 },
    { cell: [4, 0], colour: "blue", order: 4 },
    { cell: [5, 2], colour: "purple", order: 5 },
  ];
  const farBoss = { pos: new Vec(9.5, 4.5), friend: false };

  it("comes right after the critter's, and stays on though more mushrooms than there are lights are nearer", () => {
    const map = cave(true, five);
    const board = createBoard(map, { solved: ["shrooms"] });

    const sources = lightSources(map, critter, board, [farBoss]);

    expect(sources).toHaveLength(7);
    const boss = { pos: farBoss.pos, radius: 5, color: "boss" };
    expect(sources.slice(0, 2)).toEqual([lantern, boss]);
    const on = activeLights(sources, MAX_LIGHTS);
    expect(on).toHaveLength(4);
    expect(on.slice(0, 2)).toEqual([lantern, boss]);
  });

  it("goes out once the boss is a friend", () => {
    const map = cave(true, []);
    const friend = { ...farBoss, friend: true };

    expect(lightSources(map, critter, createBoard(map), [friend])).toEqual([
      lantern,
    ]);
  });

  it("is not there on a map that is not dark", () => {
    const map = cave(false, []);

    expect(lightSources(map, critter, createBoard(map), [farBoss])).toEqual([]);
  });
});

describe("the light of a companion", () => {
  /** Where the companion trails the critter. */
  const pos = new Vec(5.25, 1.5);
  const glow = { pos, radius: 2.5, color: "companion" };

  /** A companion of the shipped species with this id. */
  const companion = (id: string) => ({
    pos,
    species: shipped.find((species) => species.id === id)!,
  });

  it.each([
    { id: "firefly", place: "dark", dark: true, want: [lantern, glow] },
    { id: "snail", place: "dark", dark: true, want: [lantern] },
    { id: "firefly", place: "lit", dark: false, want: [] },
  ])("of a $id on a $place map: $want.length lights", ({ id, dark, want }) => {
    const map = cave(dark, []);
    const board = createBoard(map);

    expect(lightSources(map, critter, board, [], companion(id))).toEqual(want);
  });

  it("shares the lights with a boss and mushrooms, and the critter's still comes first", () => {
    const map = cave(true, [
      { cell: [1, 1], colour: "blue", order: 1 },
      { cell: [6, 1], colour: "red", order: 2 },
      { cell: [8, 3], colour: "purple", order: 3 },
    ]);
    const board = createBoard(map, { solved: ["shrooms"] });
    const boss = { pos: new Vec(9.5, 4.5), friend: false };

    const on = activeLights(
      lightSources(map, critter, board, [boss], companion("firefly")),
      MAX_LIGHTS,
    );

    expect(on.map(({ color }) => color)).toEqual([
      "lantern",
      "boss",
      "companion",
      "red",
    ]);
  });
});

describe("the lights that are on", () => {
  it("are the critter's and the nearest ones up to the cap, the earlier of two as near", () => {
    const map = cave(true, [
      { cell: [8, 3], colour: "purple", order: 1 },
      { cell: [7, 1], colour: "red", order: 2 },
      { cell: [1, 1], colour: "blue", order: 3 },
      { cell: [4, 3], colour: "yellow", order: 4 },
      { cell: [5, 1], colour: "green", order: 5 },
    ]);
    const board = createBoard(map, { solved: ["shrooms"] });

    const on = activeLights(lightSources(map, critter, board), MAX_LIGHTS);

    expect(on.map(({ color }) => color)).toEqual([
      "lantern",
      "green",
      "yellow",
      "red",
    ]);
  });
});
