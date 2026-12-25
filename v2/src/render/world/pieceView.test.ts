import { Mesh } from "three";
import { expect, it } from "vitest";
import { Rect, Vec } from "../../rules/geom/geom";
import { createBoard } from "../../rules/world/board";
import { createGates } from "../../rules/world/gates";
import { createRoomLocks } from "../../rules/world/rooms";
import { parseMap } from "../../rules/world/tilemap";
import { createPieceView, type PieceView } from "./pieceView";

/**
 * A map of 6 by 2 cells with these objects, each on a cell of the top row unless
 * its fields say otherwise.
 */
function mapOf(
  objects: Record<number, [type: string, properties?: object, fields?: object]>,
) {
  return parseMap({
    orientation: "orthogonal",
    width: 6,
    height: 2,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [],
    layers: [
      {
        name: "objects",
        type: "objectgroup",
        objects: Object.entries(objects).map(
          ([col, [type, properties = {}, fields = {}]]) => ({
            // The id of an object is its column and 1.
            id: Number(col) + 1,
            type,
            x: Number(col) * 128,
            y: 0,
            width: 128,
            height: 128,
            properties: Object.entries(properties).map(([name, value]) => ({
              name,
              value,
            })),
            ...fields,
          }),
        ),
      },
    ],
  });
}

const allOpen = () => false;

/** Where everything that shows stands, by the name of its model. */
function shownIn({ object }: PieceView) {
  const shown: Record<string, number[]> = {};
  object.traverseVisible((child) => {
    if (child instanceof Mesh) {
      shown[child.name] = child.position.toArray();
    }
  });
  return shown;
}

it("a pushed block slides to its new cell", () => {
  const map = mapOf({ 1: ["push_block"] });
  const board = createBoard(map);
  const view = createPieceView(map);
  view.update(board, allOpen, 0);
  expect(shownIn(view)).toEqual({ push_block: [1.5, 0, 0.5] });

  board.push({ col: 1, row: 0 }, "right");
  view.update(board, allOpen, 0.05);
  const [x] = shownIn(view).push_block;
  view.update(board, allOpen, 0.1);

  expect(x).toBeGreaterThan(1.5);
  expect(x).toBeLessThan(2.5);
  expect(shownIn(view)).toEqual({ push_block: [2.5, 0, 0.5] });
});

it("a block of a puzzle solved before is on its switch from the first frame", () => {
  const map = mapOf({
    0: ["push_block", { puzzle: "room" }],
    3: ["flower_switch", { puzzle: "room" }],
  });
  const view = createPieceView(map);

  view.update(createBoard(map, { solved: ["room"] }), allOpen, 0);

  expect(shownIn(view).push_block).toEqual([3.5, 0, 0.5]);
});

it("an opened door and a cut bramble are no longer drawn", () => {
  const map = mapOf({
    0: ["door", { key: true }],
    4: ["bramble"],
  });
  const board = createBoard(map);
  const view = createPieceView(map);
  view.update(board, allOpen, 0);
  expect(shownIn(view)).toEqual({
    door: [0.5, 0, 0.5],
    bramble: [4.5, 0, 0.5],
  });

  board.unlock(1);
  view.update(board, allOpen, 0);
  expect(Object.keys(shownIn(view))).toEqual(["bramble"]);

  board.cut(5);
  view.update(board, allOpen, 0);
  expect(shownIn(view)).toEqual({});
});

it("a closed gate is drawn and an open one is not", () => {
  const map = mapOf({
    1: ["gate", { needs: "light" }],
    4: ["gate", { needs: "quest", quest: "fix_bridge" }],
  });
  const board = createBoard(map);
  const gates = createGates(map.gates, board.walls);
  const view = createPieceView(map);

  gates.update(({ needs }) => needs === "light");
  view.update(board, gates.closed, 0);
  expect(shownIn(view)).toEqual({ quest_gate: [4.5, 0, 0.5] });

  gates.update(({ needs }) => needs === "quest");
  view.update(board, gates.closed, 0);
  expect(shownIn(view)).toEqual({ light_gate: [1.5, 0, 0.5] });
});

it("the door of a room is drawn while its room is locked and gone when the room is cleared", () => {
  const twoCells = { width: 256, height: 256 };
  const map = mapOf({
    0: ["room", { locks_doors: true }, { ...twoCells, name: "left" }],
    2: ["room_door", { room: "left" }, { height: 256 }],
    3: ["room_door", { room: "right" }],
    4: ["room", { locks_doors: true }, { ...twoCells, name: "right" }],
  });
  let defeated = false;
  const enemies = [
    { pos: new Vec(1, 1), defeated: () => defeated },
    { pos: new Vec(5, 1), defeated: () => false },
  ];
  const board = createBoard(map);
  const locks = createRoomLocks(map.rooms, board.walls, enemies);
  const view = createPieceView(map);
  const draw = () => {
    view.update(board, allOpen, 0);
    view.showRoomDoors(locks.locked);
  };
  expect(shownIn(view)).toEqual({});

  // The feet of a critter in the left room.
  const feet = new Rect(new Vec(0.5, 0.5), new Vec(1, 1));
  locks.update(feet);
  draw();
  expect(shownIn(view)).toEqual({ room_door: [2.5, 0, 1] });

  defeated = true;
  locks.update(feet);
  draw();
  expect(shownIn(view)).toEqual({});
});
