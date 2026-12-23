import { describe, expect, it } from "vitest";
import type { Facing } from "../entity/facing";
import { type Board, type BoardStart, createBoard } from "./board";
import type { Cell, Grid } from "./collision";
import { type GameMap, parseMap } from "./tilemap";

/**
 * A map whose collision layer is drawn by picture, one text per row where # is
 * a wall and . is open, with these objects on its objects layer.
 */
function boardMap(picture: string[], ...objects: object[]): GameMap {
  const size = { width: picture[0].length, height: picture.length };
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
        data: [...picture.join("")].map((cell) => (cell === "#" ? 1 : 0)),
      },
      { name: "objects", type: "objectgroup", objects },
    ],
  });
}

/** An object that covers the cells from (col, row), one unless size says more. */
function piece(
  id: number,
  type: string,
  [col, row]: [number, number],
  properties: Record<string, unknown> = {},
  { cols = 1, rows = 1 } = {},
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

/** The solid cells of a grid, drawn like the picture of boardMap. */
function drawn(grid: Grid): string[] {
  return Array.from({ length: grid.rows }, (_, row) =>
    Array.from({ length: grid.cols }, (_, col) =>
      grid.solid(col, row) ? "#" : ".",
    ).join(""),
  );
}

function at(col: number, row: number): Cell {
  return { col, row };
}

describe("push blocks and switches", () => {
  // The door 5 stays closed because no block stands on its switch 6. The step
  // tile 10 and the switch are not solid.
  const crowded = boardMap(
    ["#.....", "......", "......", "......"],
    piece(1, "push_block", [1, 0]),
    piece(2, "push_block", [1, 1]),
    piece(3, "push_block", [2, 1]),
    piece(4, "push_block", [3, 2]),
    piece(5, "door", [4, 2], { puzzle: "gate" }),
    piece(6, "flower_switch", [5, 3], { puzzle: "gate" }),
    piece(7, "push_block", [5, 0]),
    piece(8, "push_block", [1, 3]),
    piece(9, "mushroom", [0, 3], {
      puzzle: "shrooms",
      order: 1,
      colour: "red",
    }),
    piece(10, "step_tile", [2, 3], { puzzle: "steps", order: 1 }),
    piece(11, "pot", [4, 0]),
  );

  it.each<{ into: string; from: Cell; facing: Facing }>([
    { into: "into a wall of the map", from: at(1, 0), facing: "left" },
    { into: "off the top of the map", from: at(1, 0), facing: "up" },
    { into: "off the right of the map", from: at(5, 0), facing: "right" },
    { into: "into another block", from: at(1, 1), facing: "right" },
    { into: "into a closed door", from: at(3, 2), facing: "right" },
    { into: "into a mushroom", from: at(1, 3), facing: "left" },
    { into: "into a standing pot", from: at(5, 0), facing: "left" },
  ])("a block cannot be pushed $into", ({ from, facing }) => {
    const board = createBoard(crowded);

    expect(board.push(from, facing)).toBe(false);

    expect([1, 2, 3, 4, 7, 8].map((id) => board.blockCell(id))).toEqual([
      at(1, 0),
      at(1, 1),
      at(2, 1),
      at(3, 2),
      at(5, 0),
      at(1, 3),
    ]);
    expect(drawn(board.walls)).toEqual([
      "##..##",
      ".##...",
      "...##.",
      "##....",
    ]);
  });

  it("blocks on every switch solve the puzzle and open its door, which stays open when a block is pushed off", () => {
    const board = createBoard(
      boardMap(
        ["......", "......", "......", "......"],
        piece(1, "push_block", [0, 1], { puzzle: "gate" }),
        piece(2, "push_block", [0, 2], { puzzle: "gate" }),
        piece(3, "flower_switch", [1, 1], { puzzle: "gate" }),
        piece(4, "flower_switch", [1, 2], { puzzle: "gate" }),
        piece(5, "door", [4, 1], { puzzle: "gate" }, { rows: 2 }),
      ),
    );

    expect(board.push(at(0, 1), "right")).toBe(true);
    expect(board.solved("gate")).toBe(false);
    expect(board.doorOpen(5)).toBe(false);
    expect(board.takeSolved()).toEqual([]);
    expect(drawn(board.walls)).toEqual([
      "......",
      ".#..#.",
      "#...#.",
      "......",
    ]);

    expect(board.push(at(0, 2), "right")).toBe(true);
    expect(board.solved("gate")).toBe(true);
    expect(board.doorOpen(5)).toBe(true);
    expect(board.takeSolved()).toEqual(["gate"]);
    expect(board.takeSolved()).toEqual([]);
    expect(drawn(board.walls)).toEqual([
      "......",
      ".#....",
      ".#....",
      "......",
    ]);

    expect(board.push(at(1, 1), "right")).toBe(true);
    expect(board.blockCell(1)).toEqual(at(2, 1));
    expect(board.blockAt(at(2, 1))).toBe(1);
    expect(board.blockAt(at(1, 1))).toBeUndefined();
    expect(board.solved("gate")).toBe(true);
    expect(board.doorOpen(5)).toBe(true);
    expect(board.takeSolved()).toEqual([]);
    expect(drawn(board.walls)).toEqual([
      "......",
      "..#...",
      ".#....",
      "......",
    ]);
  });

  it("a puzzle remembered as solved starts with its door open and its blocks on its switches, and is not announced again", () => {
    // Block 6 belongs to no puzzle and stays. The door stands on a wall of the
    // map at (4,1), which is still a wall once the door is open.
    const board = createBoard(
      boardMap(
        ["......", "....#.", "......", "......"],
        piece(1, "push_block", [0, 1], { puzzle: "gate" }),
        piece(2, "push_block", [0, 2], { puzzle: "gate" }),
        piece(3, "flower_switch", [1, 1], { puzzle: "gate" }),
        piece(4, "flower_switch", [1, 2], { puzzle: "gate" }),
        piece(5, "door", [4, 1], { puzzle: "gate" }, { rows: 2 }),
        piece(6, "push_block", [3, 3]),
      ),
      { solved: ["gate"] },
    );

    expect(board.solved("gate")).toBe(true);
    expect(board.doorOpen(5)).toBe(true);
    expect([1, 2, 6].map((id) => board.blockCell(id))).toEqual([
      at(1, 1),
      at(1, 2),
      at(3, 3),
    ]);
    expect(drawn(board.walls)).toEqual([
      "......",
      ".#..#.",
      ".#....",
      "...#..",
    ]);
    expect(board.takeSolved()).toEqual([]);
  });
});

describe("mushrooms", () => {
  /**
   * A room whose mushrooms 1, 2 and 3 are second, first and third in the order
   * of their painting. The door 5 opens when they are solved.
   */
  function mushroomRoom(): Board {
    const puzzle = "shrooms";
    return createBoard(
      boardMap(
        ["......", "......", "......", "......"],
        piece(1, "mushroom", [1, 1], { puzzle, order: 2, colour: "blue" }),
        piece(2, "mushroom", [3, 1], { puzzle, order: 1, colour: "red" }),
        piece(3, "mushroom", [5, 1], { puzzle, order: 3, colour: "yellow" }),
        piece(4, "painting", [0, 0], { puzzle }),
        piece(5, "door", [3, 3], { puzzle }),
      ),
    );
  }

  const lit = (board: Board) => [1, 2, 3].map((id) => board.lit(id));

  it("lit in the painting's order solve the room and open its door", () => {
    const board = mushroomRoom();

    expect(board.light(2)).toBe(true);
    expect(board.light(1)).toBe(true);
    expect(lit(board)).toEqual([true, true, false]);
    expect(board.solved("shrooms")).toBe(false);
    expect(board.doorOpen(5)).toBe(false);

    board.light(3);
    expect(lit(board)).toEqual([true, true, true]);
    expect(board.solved("shrooms")).toBe(true);
    expect(board.doorOpen(5)).toBe(true);
    expect(board.takeSolved()).toEqual(["shrooms"]);
    expect(drawn(board.walls)).toEqual([
      "......",
      ".#.#.#",
      "......",
      "......",
    ]);
  });

  it("go out when one is lit out of order, and the door stays closed", () => {
    const board = mushroomRoom();

    board.light(2);
    board.light(3);

    expect(lit(board)).toEqual([false, false, false]);
    expect(board.solved("shrooms")).toBe(false);
    expect(board.doorOpen(5)).toBe(false);
    expect(board.takeSolved()).toEqual([]);
    expect(drawn(board.walls)).toEqual([
      "......",
      ".#.#.#",
      "......",
      "...#..",
    ]);
  });
});

describe("step tiles", () => {
  /**
   * A room whose tiles 1, 2 and 3 are first, third and second in their order.
   * The door 4 opens when they are solved.
   */
  function tileRoom(): Board {
    const puzzle = "steps";
    return createBoard(
      boardMap(
        ["......", "......", "......"],
        piece(1, "step_tile", [0, 1], { puzzle, order: 1 }),
        piece(2, "step_tile", [1, 1], { puzzle, order: 3 }),
        piece(3, "step_tile", [2, 1], { puzzle, order: 2 }),
        piece(4, "door", [4, 1], { puzzle }),
      ),
    );
  }

  const pressed = (board: Board) => [1, 2, 3].map((id) => board.pressed(id));

  it("stepped on in order solve the room and open its door", () => {
    const board = tileRoom();

    expect(board.step(at(0, 1))).toBe(true);
    expect(board.step(at(2, 1))).toBe(true);
    expect(pressed(board)).toEqual([true, false, true]);
    expect(board.solved("steps")).toBe(false);
    expect(board.doorOpen(4)).toBe(false);

    board.step(at(1, 1));
    expect(pressed(board)).toEqual([true, true, true]);
    expect(board.solved("steps")).toBe(true);
    expect(board.doorOpen(4)).toBe(true);
    expect(board.takeSolved()).toEqual(["steps"]);
    expect(drawn(board.walls)).toEqual(["......", "......", "......"]);
  });

  it("are released by a wrong one, and a cell without a tile changes nothing", () => {
    const board = tileRoom();

    board.step(at(0, 1));
    board.step(at(2, 1));
    expect(board.step(at(3, 1))).toBe(false);
    expect(pressed(board)).toEqual([true, false, true]);

    // The wrong tile is the first of the order, so it counts as a fresh start.
    board.step(at(0, 1));
    expect(pressed(board)).toEqual([true, false, false]);

    board.step(at(1, 1));
    expect(pressed(board)).toEqual([false, false, false]);
    expect(board.solved("steps")).toBe(false);
    expect(board.doorOpen(4)).toBe(false);
    expect(board.takeSolved()).toEqual([]);
  });
});

describe("what the playthrough remembers of a board", () => {
  it("starts a solved mushroom or tile puzzle all lit or pressed, with its door open", () => {
    const board = createBoard(
      boardMap(
        ["......", "......", "......"],
        piece(1, "mushroom", [0, 0], {
          puzzle: "shrooms",
          order: 2,
          colour: "red",
        }),
        piece(2, "mushroom", [1, 0], {
          puzzle: "shrooms",
          order: 1,
          colour: "blue",
        }),
        piece(3, "door", [5, 0], { puzzle: "shrooms" }),
        piece(4, "step_tile", [0, 2], { puzzle: "steps", order: 1 }),
        piece(5, "step_tile", [1, 2], { puzzle: "steps", order: 2 }),
        piece(6, "door", [5, 2], { puzzle: "steps" }),
      ),
      { solved: ["shrooms", "steps"] },
    );

    expect([board.lit(1), board.lit(2), board.doorOpen(3)]).toEqual([
      true,
      true,
      true,
    ]);
    expect([board.pressed(4), board.pressed(5), board.doorOpen(6)]).toEqual([
      true,
      true,
      true,
    ]);
    expect(drawn(board.walls)).toEqual(["##....", "......", "......"]);
    expect(board.takeSolved()).toEqual([]);
  });
});

describe("starting over after a nap", () => {
  it("puts back the pots and the pieces of an unsolved puzzle, and leaves a solved one solved with its door open", () => {
    const board = createBoard(
      boardMap(
        ["......", "......", "......"],
        piece(1, "push_block", [0, 0], { puzzle: "done" }),
        piece(2, "flower_switch", [1, 0], { puzzle: "done" }),
        piece(3, "door", [5, 0], { puzzle: "done" }),
        piece(4, "push_block", [0, 1], { puzzle: "open" }),
        piece(5, "flower_switch", [5, 1], { puzzle: "open" }),
        piece(6, "pot", [1, 1]),
        piece(7, "mushroom", [0, 2], {
          puzzle: "lights",
          order: 1,
          colour: "red",
        }),
        piece(8, "mushroom", [5, 2], {
          puzzle: "lights",
          order: 2,
          colour: "blue",
        }),
      ),
    );
    board.push(at(0, 0), "right");
    // Off its switch again, and the other block onto the cell of the pot.
    board.push(at(1, 0), "right");
    board.lift(6);
    board.push(at(0, 1), "right");
    board.light(7);
    expect(board.takeSolved()).toEqual(["done"]);

    board.startOver();

    expect(board.blockCell(1)).toEqual(at(1, 0));
    expect(board.blockCell(4)).toEqual(at(0, 1));
    expect(board.potStanding(6)).toBe(true);
    expect(board.lit(7)).toBe(false);
    expect(board.solved("done")).toBe(true);
    expect(board.doorOpen(3)).toBe(true);
    expect(board.takeSolved()).toEqual([]);
    expect(drawn(board.walls)).toEqual([".#....", "##....", "#....#"]);
  });
});

describe("obstacles", () => {
  it("a pot stops a block until it is lifted", () => {
    const board = createBoard(
      boardMap(
        [".....", ".....", "....."],
        piece(1, "push_block", [0, 1]),
        piece(2, "pot", [2, 1]),
      ),
    );

    expect(board.push(at(0, 1), "right")).toBe(true);
    expect(board.push(at(1, 1), "right")).toBe(false);
    expect(board.potStanding(2)).toBe(true);

    board.lift(2);
    expect(board.potStanding(2)).toBe(false);

    expect(board.push(at(1, 1), "right")).toBe(true);
    expect(board.blockCell(1)).toEqual(at(2, 1));
  });

  it("a key door blocks the way until unlocked, a puzzle door cannot be unlocked, and a door remembered as open starts open", () => {
    const board = createBoard(
      boardMap(
        [".....", ".....", "....."],
        piece(1, "door", [1, 0], { key: true }),
        piece(2, "door", [3, 0], { key: true }),
        piece(3, "door", [1, 2], { puzzle: "gate" }),
        piece(4, "flower_switch", [4, 2], { puzzle: "gate" }),
      ),
      { openDoors: [2] },
    );

    expect([board.doorOpen(1), board.doorOpen(2)]).toEqual([false, true]);
    expect(drawn(board.walls)).toEqual([".#...", ".....", ".#..."]);

    expect(board.unlock(3)).toBe(false);
    expect(board.unlock(1)).toBe(true);
    expect([board.doorOpen(1), board.doorOpen(3)]).toEqual([true, false]);
    expect(drawn(board.walls)).toEqual([".....", ".....", ".#..."]);
  });

  it("a bramble blocks the way until cut, and a cut one stays open", () => {
    const board = createBoard(
      boardMap(
        [".....", ".....", "....."],
        piece(1, "bramble", [2, 1]),
        piece(2, "bramble", [4, 1]),
        piece(3, "push_block", [1, 1]),
        piece(4, "pot", [0, 0]),
      ),
      { cutBrambles: [2] },
    );

    expect(board.brambleStanding(1)).toBe(true);
    expect(board.brambleStanding(2)).toBe(false);
    expect(drawn(board.walls)).toEqual(["#....", ".##..", "....."]);
    expect(board.push(at(1, 1), "right")).toBe(false);
    // A bramble that is cut already, a pot, and an id that is not on the map.
    expect([2, 4, 99].map((id) => board.cut(id))).toEqual([
      false,
      false,
      false,
    ]);

    expect(board.cut(1)).toBe(true);
    expect(board.cut(1)).toBe(false);
    expect(board.brambleStanding(1)).toBe(false);
    expect(drawn(board.walls)).toEqual(["#....", ".#...", "....."]);
    expect(board.push(at(1, 1), "right")).toBe(true);
  });

  const closedWater = ["..##.", ".###.", "..##."];
  const openWater = [".....", ".#.#.", "....."];

  it.each<{
    when: string;
    start: BoardStart;
    wadeLater: boolean;
    wading: boolean;
    walls: string[];
  }>([
    {
      when: "blocks the way without wading",
      start: {},
      wadeLater: false,
      wading: false,
      walls: closedWater,
    },
    {
      when: "is open to a critter that wades from the start",
      start: { wading: true },
      wadeLater: false,
      wading: true,
      walls: openWater,
    },
    {
      when: "opens when wading begins later",
      start: {},
      wadeLater: true,
      wading: true,
      walls: openWater,
    },
  ])(
    "shallow water $when, and a wall under it stays a wall",
    ({ start, wadeLater, wading, walls }) => {
      const board = createBoard(
        boardMap(
          [".....", "...#.", "....."],
          piece(1, "shallow_water", [2, 0], {}, { cols: 2, rows: 3 }),
          piece(2, "push_block", [1, 1]),
        ),
        start,
      );
      if (wadeLater) {
        board.wade();
      }

      expect(board.wading()).toBe(wading);
      expect(drawn(board.walls)).toEqual(walls);
      expect(board.push(at(1, 1), "right")).toBe(wading);
    },
  );
});

it("playing on a board leaves the map's own collision grid as it was", () => {
  const map = boardMap(
    ["#....", "....."],
    piece(1, "push_block", [1, 0]),
    piece(2, "door", [3, 0], { key: true }),
    piece(3, "bramble", [4, 0]),
    piece(4, "shallow_water", [3, 1], {}, { cols: 2 }),
  );
  const board = createBoard(map);

  board.push(at(1, 0), "right");
  board.unlock(2);
  board.cut(3);
  board.wade();

  expect(drawn(board.walls)).toEqual(["#.#..", "....."]);
  expect(drawn(map.collision)).toEqual(["#....", "....."]);
});
