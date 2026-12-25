import { Color, Mesh } from "three";
import { expect, it } from "vitest";
import { parseMap } from "../../rules/world/tilemap";
import { PALETTE } from "../palette";
import {
  buildPieceMesh,
  paintingColours,
  type PieceModel,
  type PieceModelOptions,
} from "./pieceModels";

const EVERY_COLOUR = ["red", "blue", "yellow", "green", "purple"];

// The areas are larger than any on the shipped maps.
it.each<[PieceModel, PieceModelOptions]>([
  ["push_block", {}],
  ["flower_switch", {}],
  ["mushroom", { colour: "red" }],
  ["painting", { colours: EVERY_COLOUR }],
  ["step_tile", { order: 9 }],
  ["door", { width: 12, depth: 12 }],
  ["door", { width: 12, depth: 12, key: true }],
  ["room_door", { width: 12, depth: 12 }],
  ["bramble", {}],
  ["shallow_water", { width: 40, depth: 40 }],
  ["light_gate", { width: 12, depth: 12 }],
  ["quest_gate", { width: 12, depth: 12 }],
])("draws a %s %o as one mesh of at most 500 triangles", (kind, options) => {
  const mesh = buildPieceMesh(kind, options);
  const { index, attributes } = mesh.geometry;

  expect(mesh).toBeInstanceOf(Mesh);
  expect(mesh.children).toEqual([]);
  expect((index ?? attributes.position).count / 3).toBeLessThanOrEqual(500);
});

it("shows the colours of its puzzle's mushrooms on a painting, in solve order from left to right", () => {
  const { puzzles } = mapOf(
    mushroom(1, "room", 3, "yellow"),
    mushroom(2, "room", 1, "red"),
    mushroom(3, "other_room", 1, "green"),
    mushroom(4, "room", 2, "blue"),
  );

  const painting = buildPieceMesh("painting", {
    colours: paintingColours(puzzles, "room"),
  });

  expect(
    colorsFromLeftToRight(painting, [
      PALETTE.poppyRed,
      PALETTE.pondBlue,
      PALETTE.sunnyYellow,
      PALETTE.meadowGreen,
    ]),
  ).toEqual([PALETTE.poppyRed, PALETTE.pondBlue, PALETTE.sunnyYellow]);
});

/** Those of these colours that the mesh has, by the middle of what is in each. */
function colorsFromLeftToRight(
  { geometry }: Mesh,
  colors: readonly number[],
): number[] {
  const { position, color } = geometry.attributes;
  const places = new Map<number, number[]>();
  for (let vertex = 0; vertex < position.count; vertex++) {
    const hex = new Color().fromBufferAttribute(color, vertex).getHex();
    places.set(hex, [...(places.get(hex) ?? []), position.getX(vertex)]);
  }
  const middle = (hex: number) => {
    const xs = places.get(hex)!;
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  return colors
    .filter((hex) => places.has(hex))
    .sort((a, b) => middle(a) - middle(b));
}

/** A map of one row with an object on each cell. */
function mapOf(...objects: object[]) {
  const size = { width: objects.length, height: 1 };
  return parseMap({
    ...size,
    orientation: "orthogonal",
    infinite: false,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [{ firstgid: 1, name: "solid", tilecount: 1 }],
    layers: [
      {
        ...size,
        name: "collision",
        type: "tilelayer",
        data: objects.map(() => 0),
      },
      {
        name: "objects",
        type: "objectgroup",
        objects: objects.map((object, col) => ({
          ...object,
          x: col * 128,
          y: 0,
          width: 128,
          height: 128,
        })),
      },
    ],
  });
}

function mushroom(
  id: number,
  puzzle: string,
  order: number,
  colour: string,
): object {
  const properties = Object.entries({ puzzle, order, colour });
  return {
    id,
    type: "mushroom",
    properties: properties.map(([name, value]) => ({ name, value })),
  };
}
