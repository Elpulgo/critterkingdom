import { describe, expect, it } from "vitest";
import { Player } from "../entity/player";
import { Rect, Vec } from "../geom/geom";
import type { Grid } from "./collision";
import { parseMap } from "./tilemap";
import { standingWalls, walkableArea } from "./walls";

/** The solid cells of a grid, one text per row: # is solid and . is open. */
function drawn(grid: Grid): string[] {
  return Array.from({ length: grid.rows }, (_, row) =>
    Array.from({ length: grid.cols }, (_, col) =>
      grid.solid(col, row) ? "#" : ".",
    ).join(""),
  );
}

/** An object that covers cols x rows cells from its top left cell. */
function piece(
  id: number,
  type: string,
  [col, row, cols, rows]: [number, number, number, number],
  properties: Record<string, unknown> = {},
): object {
  return {
    id,
    type,
    x: col * 128,
    y: row * 128,
    width: cols * 128,
    height: rows * 128,
    properties: Object.entries(properties).map(([name, value]) => ({
      name,
      value,
    })),
  };
}

describe("the walkable area of a map", () => {
  it.each([
    {
      corner: "top left",
      dir: new Vec(-1, -1),
      feet: new Rect(new Vec(0, 0), new Vec(0.75, 0.625)),
    },
    {
      corner: "bottom right",
      dir: new Vec(1, 1),
      feet: new Rect(new Vec(4.25, 2.375), new Vec(5, 3)),
    },
  ])(
    "keeps the whole feet box of a player who walks into the $corner corner inside the map",
    ({ dir, feet }) => {
      const area = walkableArea({ cols: 5, rows: 3 });
      const player = new Player(new Vec(2.5, 1.5));

      for (let tick = 0; tick < 60; tick++) {
        player.update(1 / 60, dir, area);
      }

      expect(player.box()).toEqual(feet);
    },
  );
});

describe("the standing walls of a map", () => {
  it("block every cell of a solid piece, and leave switches, step tiles, paintings and the map's own grid as they are", () => {
    const map = parseMap({
      orientation: "orthogonal",
      infinite: false,
      width: 6,
      height: 3,
      tilewidth: 128,
      tileheight: 128,
      tilesets: [{ firstgid: 1, name: "solid", tilecount: 1 }],
      layers: [
        {
          name: "collision",
          type: "tilelayer",
          width: 6,
          height: 3,
          // Walls at (4,0), and at (1,1) under the water.
          data: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        },
        {
          name: "objects",
          type: "objectgroup",
          objects: [
            piece(1, "push_block", [0, 0, 1, 1]),
            piece(2, "mushroom", [1, 0, 1, 1], {
              puzzle: "shrooms",
              order: 1,
              colour: "red",
            }),
            piece(3, "pot", [2, 0, 1, 1]),
            piece(4, "bramble", [3, 0, 1, 1]),
            piece(5, "flower_switch", [5, 0, 1, 1], { puzzle: "gate" }),
            piece(6, "shallow_water", [0, 1, 2, 2]),
            piece(7, "door", [3, 1, 2, 1], { key: true }),
            piece(8, "step_tile", [5, 1, 1, 1], { puzzle: "steps", order: 1 }),
            piece(9, "painting", [3, 2, 1, 1], { puzzle: "shrooms" }),
          ],
        },
      ],
    });

    expect(drawn(standingWalls(map))).toEqual(["#####.", "##.##.", "##...."]);
    expect(drawn(map.collision)).toEqual(["....#.", ".#....", "......"]);
  });
});
