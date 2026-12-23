import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { Vec } from "../rules/geom/geom";
import { parseCatalog } from "../rules/inventory/catalog";
import { createSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import { createActors } from "./actors";
import { sessionPieces } from "./sessionPieces";

const assets = new URL("../../../assets/", import.meta.url);

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(path, assets), "utf8"));
}

const catalog = parseCatalog(await readJson("data/items.json"));

/** A new session, and what makes a visit to the shipped map with this name. */
async function play(mapName: string) {
  const map = parseMap(await readJson(`maps/${mapName}.tmj`));
  const session = createSession([], catalog);
  const pieces = sessionPieces(session, mapName, catalog, []);
  const visit = () => createActors(map, () => 0.5, { pieces });
  return { session, pieces, visit };
}

it("a solved puzzle is still solved on the next visit, and an unsolved one starts over", async () => {
  const { session, visit } = await play("puzzle_test");
  const first = visit();
  for (const [col, row] of [
    [16, 7],
    [19, 7],
    [19, 5],
    [16, 5],
  ]) {
    first.board.step({ col, row });
  }
  first.update(1 / 60, { move: new Vec(0, 0), paw: false, backpack: false });
  // One cell up, next to its switch.
  expect(first.board.push({ col: 3, row: 6 }, "up")).toBe(true);
  expect(session.puzzleSolved({ map: "puzzle_test", id: "tile_room" })).toBe(
    true,
  );

  const { board } = visit();

  expect(board.doorOpen(14)).toBe(true);
  expect(board.blockCell(2)).toEqual({ col: 3, row: 6 });
  expect(board.doorOpen(4)).toBe(false);
});

it("a key door opened with a key is still open on the next visit", async () => {
  const { session, pieces, visit } = await play("puzzle_test");
  expect(pieces.unlockDoor(18)).toBe(false);
  expect(visit().board.doorOpen(18)).toBe(false);

  session.give("key");
  expect(pieces.unlockDoor(18)).toBe(true);

  expect(visit().board.doorOpen(18)).toBe(true);
});

it("a cut bramble is still gone on the next visit", async () => {
  const { pieces, visit } = await play("gate_test");
  expect(visit().board.brambleStanding(4)).toBe(true);

  pieces.onBrambleCut(4);

  expect(visit().board.brambleStanding(4)).toBe(false);
});
