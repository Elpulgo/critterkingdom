import { expect, it } from "vitest";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import type { Rng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { type Actors, createActors } from "./actors";
import { sessionItems } from "./sessionItems";
import { sessionPieces } from "./sessionPieces";

const TICK = 1 / 60;

/** An open field of 10 by 10 cells. The upper rows can be higher ground. */
function field(objects: object[] = [], highRows = 0): GameMap {
  const size = { width: 10, height: 10 };
  return parseMap({
    orientation: "orthogonal",
    ...size,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [
      {
        firstgid: 1,
        name: "t",
        tilecount: 2,
        tiles: [
          {
            id: 1,
            properties: [{ name: "height", type: "float", value: 0.5 }],
          },
        ],
      },
    ],
    layers: [
      {
        name: "ground",
        type: "tilelayer",
        ...size,
        data: Array.from({ length: 100 }, (_, i) =>
          i < highRows * 10 ? 2 : 1,
        ),
      },
      { name: "objects", type: "objectgroup", objects },
    ],
  });
}

function spawnAt(col: number, row: number) {
  const type = "player_spawn";
  return { id: 1, name: "start", type, x: col * 128, y: row * 128 };
}

/** Only villagers draw from it. */
const rng: Rng = () => 0.5;

const NO_COMMANDS: Commands = {
  move: new Vec(0, 0),
  paw: false,
  backpack: false,
};

const PAW: Commands = { ...NO_COMMANDS, paw: true };

/**
 * Gives the same commands for some ticks. Returns whom the fox started to talk
 * to, once for every time.
 */
function run(actors: Actors, ticks: number, commands = NO_COMMANDS): string[] {
  const talkedTo: string[] = [];
  for (let i = 0; i < ticks; i++) {
    const id = actors.update(TICK, commands);
    if (id !== undefined) {
      talkedTo.push(id);
    }
  }
  return talkedTo;
}

/** A villager that stands still at (6, 5). */
const owl = {
  id: 2,
  type: "npc",
  x: 6 * 128,
  y: 5 * 128,
  width: 0,
  height: 0,
  properties: [{ name: "id", type: "string", value: "mayor_owl" }],
};

it("walks the fox round and round its spawn in the demo, facing the way it goes", () => {
  const actors = createActors(field([spawnAt(4, 6)]), rng, { demoWalk: true });

  // One round of 16.5 units takes 3.7 s at 4.5 units a second.
  const facings: string[] = [];
  for (let tick = 0; tick < 4 / TICK; tick++) {
    run(actors, 1);
    const [fox] = actors.states(1);
    expect(fox.walking).toBe(true);
    // The loop reaches 2 units to each side and 1.5 up and down.
    expect(Math.abs(fox.position.x - 4)).toBeLessThanOrEqual(2);
    expect(Math.abs(fox.position.z - 6)).toBeLessThanOrEqual(1.5);
    if (facings.at(-1) !== fox.facing) {
      facings.push(fox.facing);
    }
  }

  expect(facings).toEqual(["right", "down", "left", "up", "right", "down"]);
});

it("leaves the fox standing in the middle of a map without a spawn when there is no demo", () => {
  const actors = createActors(field(), rng);

  run(actors, 60);

  expect(actors.states(1)).toEqual([
    { position: { x: 5, y: 0, z: 5 }, facing: "down", walking: false },
  ]);
});

/** A bramble on the cell from (7, 7) to (8, 8), which blocks the way. */
const bramble = {
  id: 3,
  type: "bramble",
  x: 7 * 128,
  y: 7 * 128,
  width: 128,
  height: 128,
};

it.each([
  { name: "at the given position", start: [2.5, 8], at: [2.5, 8] },
  { name: "right next to a wall", start: [6.625, 8], at: [6.625, 8] },
  { name: "on the spawn when that is in a wall", start: [6.7, 8], at: [4, 6] },
  { name: "on the spawn when that is off the map", start: [2, 11], at: [4, 6] },
])("starts the fox $name", ({ start: [x, y], at }) => {
  const map = field([spawnAt(4, 6), bramble]);

  const { player } = createActors(map, rng, { start: new Vec(x, y) });

  expect([player.pos.x, player.pos.y]).toEqual(at);
});

it("lets the fox arrive on the near side of closed water when the entrance is on the far side", () => {
  // Across the whole field, from row 7 to row 8.
  const water = {
    id: 3,
    type: "shallow_water",
    x: 0,
    y: 7 * 128,
    width: 1280,
    height: 128,
  };
  const map = field([spawnAt(1, 3), water]);

  const { player } = createActors(map, rng, { entrance: new Vec(6.5, 8.25) });

  expect(Math.floor(player.pos.x)).toBe(6);
  expect(player.pos.y).toBeGreaterThan(6);
  expect(player.pos.y).toBeLessThanOrEqual(7);
});

it("walks the fox the way the player steers", () => {
  const actors = createActors(field([spawnAt(4, 6)]), rng);

  run(actors, 30, { ...NO_COMMANDS, move: new Vec(-1, 0) });

  const [fox] = actors.states(1);
  // Half a second at 4.5 units a second.
  expect(fox.position.x).toBeCloseTo(1.75, 9);
  expect(fox).toMatchObject({ facing: "left", walking: true });
});

it("walks the fox up to a tapped villager and stops in front of it", () => {
  const actors = createActors(field([spawnAt(1, 5), owl]), rng);
  const [target] = actors.tapTargets;

  run(actors, 1, { ...NO_COMMANDS, pointer: { point: target.pos, target } });
  run(actors, 120);

  const [fox] = actors.states(1);
  expect(fox).toMatchObject({ facing: "right", walking: false });
  // It stops within reach, 1.5 units, and not on the villager's own place.
  expect(6 - fox.position.x).toBeGreaterThan(1);
  expect(6 - fox.position.x).toBeLessThanOrEqual(1.5);
});

it("starts one conversation with a tapped villager, on the tick the fox arrives", () => {
  const actors = createActors(field([spawnAt(1, 5), owl]), rng);
  const [target] = actors.tapTargets;

  // 3.5 units to go until the owl is in reach, at 0.075 units a tick.
  const onTheWay = [
    ...run(actors, 1, {
      ...NO_COMMANDS,
      pointer: { point: target.pos, target },
    }),
    ...run(actors, 45),
  ];
  const onArrival = run(actors, 3);
  const afterwards = run(actors, 120);

  expect(onTheWay).toEqual([]);
  expect(onArrival).toEqual(["mayor_owl"]);
  expect(afterwards).toEqual([]);
});

// The fox faces down when it arrives on a map, and the owl stands at (6, 5).
it("talks to the villager in front of the fox on paw, instead of swinging the stick", () => {
  const actors = createActors(field([spawnAt(6, 3.5), owl]), rng);
  const inFront = { id: "mayor_owl", pos: new Vec(6, 5) };

  expect(actors.pawTarget()).toMatchObject(inFront);
  expect(run(actors, 1, PAW)).toEqual(["mayor_owl"]);

  expect(actors.player.swinging()).toBe(false);
  expect(actors.pawTarget()).toMatchObject(inFront);
});

it.each([
  { where: "out of reach", row: 3.4 },
  { where: "behind the fox", row: 6 },
])("swings the stick on paw with a villager $where", ({ row }) => {
  const actors = createActors(field([spawnAt(6, row), owl]), rng);

  expect(actors.pawTarget()).toBeUndefined();
  expect(run(actors, 1, PAW)).toEqual([]);

  expect(actors.player.swinging()).toBe(true);
});

it("ends the fox's walk when paw starts a conversation on the way", () => {
  const actors = createActors(field([spawnAt(6, 2), owl]), rng);

  // Half a second at 4.5 units a second takes it to (6, 4.25).
  run(actors, 1, { ...NO_COMMANDS, pointer: { point: new Vec(6, 9) } });
  run(actors, 29);
  expect(run(actors, 1, PAW)).toEqual(["mayor_owl"]);
  run(actors, 60);

  expect(actors.player.pos.y).toBeCloseTo(4.25, 9);
});

it("hears no paw in the demo walk, not even when it passes a villager", () => {
  const actors = createActors(field([spawnAt(4, 6), owl]), rng, {
    demoWalk: true,
  });

  // One round, which passes right over the owl's place on its way down.
  for (let tick = 0; tick < 4 / TICK; tick++) {
    expect(actors.pawTarget()).toBeUndefined();
    expect(run(actors, 1, PAW)).toEqual([]);
    expect(actors.player.swinging()).toBe(false);
  }
});

it("draws the fox halfway between the last two ticks at alpha 0.5", () => {
  const actors = createActors(field([spawnAt(4, 6)]), rng, { demoWalk: true });

  run(actors, 2);

  // Each tick takes it 0.075 units along (0.8, -0.6), toward the first corner.
  const [{ position }] = actors.states(0.5);
  expect(position.x).toBeCloseTo(4.09, 9);
  expect(position.z).toBeCloseTo(5.9325, 9);
});

it("draws a villager after the fox, on its own place and turned to the fox when that is near", () => {
  const actors = createActors(field([spawnAt(4, 5), owl]), rng);

  run(actors, 1);

  expect(actors.states(1)[1]).toEqual({
    position: { x: 6, y: 0, z: 5 },
    facing: "left",
    walking: false,
  });
});

it.each([
  { place: "on the high ground", row: 1.5, height: 0.5 },
  { place: "at the lower edge of the high ground", row: 2, height: 0.5 },
  { place: "on the low ground", row: 2.5, height: 0 },
])("stands $place at the height of that ground", ({ row, height }) => {
  const actors = createActors(field([spawnAt(4, row)], 2), rng);

  expect(actors.states(1)[0].position).toEqual({ x: 4, y: height, z: row });
});

function itemAt(
  col: number,
  row: number,
  { id = 4, item = "berry", quest = "" } = {},
) {
  const properties = [
    { name: "item_id", type: "string", value: item },
    { name: "quest", type: "string", value: quest },
  ];
  return { id, type: "item", x: col * 128, y: row * 128, properties };
}

/**
 * A new session that knows berries, planks and boots to wade in, and the quest
 * "pie" for a berry and a plank, in that order. It keeps the items and the
 * puzzle pieces of the field.
 */
function newSession() {
  const item = (id: string) => ({ id, name: { en: id, sv: id }, icon: id });
  const collect = (id: string) => ({ type: "collect", item: id, count: 1 });
  const catalog = parseCatalog([
    item("berry"),
    item("plank"),
    { ...item("boots"), ability: "wade" },
  ]);
  const session = createSession(
    [parseQuest({ id: "pie", steps: [collect("berry"), collect("plank")] })],
    catalog,
  );
  return {
    session,
    items: sessionItems(session, "field"),
    pieces: sessionPieces(session, "field", catalog),
  };
}

const RIGHT: Commands = { ...NO_COMMANDS, move: new Vec(1, 0) };
const LEFT: Commands = { ...NO_COMMANDS, move: new Vec(-1, 0) };

it("picks up an item once, when the fox comes within half a unit of it", () => {
  const { session, items } = newSession();
  const map = field([spawnAt(4, 6), itemAt(6, 6)]);
  const actors = createActors(map, rng, { items });

  // At 0.075 units a tick: 0.575 units from the berry, and then 0.425.
  run(actors, 19, RIGHT);
  expect(session.itemCount("berry")).toBe(0);
  run(actors, 2, RIGHT);
  expect(session.itemCount("berry")).toBe(1);

  run(actors, 30, RIGHT);
  run(actors, 30, LEFT);
  expect(session.itemCount("berry")).toBe(1);
  expect(actors.tapTargets).toEqual([]);
});

it("picks up items that lie together in the order of the map", () => {
  const { session, items } = newSession();
  session.startQuest("pie");
  const map = field([
    spawnAt(4, 6),
    itemAt(4.2, 6, { id: 5, item: "berry" }),
    itemAt(4, 6, { id: 4, item: "plank" }),
  ]);

  run(createActors(map, rng, { items }), 1);

  // The plank only counts after the berry.
  expect(session.questStatus("pie")).toBe("done");
});

it.each([
  { name: "of a quest that is not active", given: true },
  { name: "on a map played without items", given: false },
])("walks past an item $name, and swings at it on paw", ({ given }) => {
  const { session, items } = newSession();
  const map = field([
    spawnAt(4, 6),
    itemAt(5, 6, { quest: given ? "pie" : "" }),
  ]);
  const actors = createActors(map, rng, given ? { items } : {});

  expect(actors.tapTargets).toEqual([]);
  // One tick to face the item.
  run(actors, 1, RIGHT);
  run(actors, 1, PAW);
  expect(actors.player.swinging()).toBe(true);

  run(actors, 60, RIGHT);
  expect(actors.player.pos.x).toBeGreaterThan(6);
  expect(session.itemCount("berry")).toBe(0);
});

// The fox faces down when it arrives on a map.
it("picks up the item in front of the fox on paw, instead of swinging the stick", () => {
  const { session, items } = newSession();
  const map = field([spawnAt(6, 3.5), itemAt(6, 4.5)]);
  const actors = createActors(map, rng, { items });

  expect(run(actors, 1, PAW)).toEqual([]);

  expect(session.itemCount("berry")).toBe(1);
  expect(actors.player.swinging()).toBe(false);
});

it("talks on paw to a villager in front of the fox, even with an item nearer", () => {
  const { session, items } = newSession();
  const map = field([spawnAt(6, 3.5), itemAt(6, 4.5), owl]);
  const actors = createActors(map, rng, { items });

  expect(run(actors, 1, PAW)).toEqual(["mayor_owl"]);

  expect(session.itemCount("berry")).toBe(0);
});

it("walks the fox to a tapped item and picks it up on arrival", () => {
  const { session, items } = newSession();
  const map = field([spawnAt(1, 5), itemAt(6, 5), { ...owl, y: 8 * 128 }]);
  const actors = createActors(map, rng, { items });
  expect(actors.tapTargets).toMatchObject([
    { id: "mayor_owl", kind: "villager" },
    { id: "berry", kind: "item", pos: { x: 6, y: 5 } },
  ]);
  const target = actors.tapTargets[1];

  // 3.5 units to go until the berry is in reach, at 0.075 units a tick.
  const pointer = { point: target.pos, target };
  run(actors, 1, { ...NO_COMMANDS, pointer });
  run(actors, 45);
  expect(session.itemCount("berry")).toBe(0);
  expect(run(actors, 3)).toEqual([]);

  expect(session.itemCount("berry")).toBe(1);
  expect(actors.states(1)[0]).toMatchObject({
    facing: "right",
    walking: false,
  });
});

/** A puzzle piece on the cells from (col, row), one unless size says more. */
function pieceAt(
  id: number,
  type: string,
  [col, row]: [number, number],
  properties: Record<string, unknown> = {},
  { cols = 1, rows = 1 } = {},
) {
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

it("opens the door and tells the session when the fox has walked over the step tiles in order, however long it stays on one", () => {
  const { session, pieces } = newSession();
  const solved = () => session.puzzleSolved({ map: "field", id: "steps" });
  const map = field([
    spawnAt(1.5, 5.5),
    pieceAt(11, "step_tile", [3, 5], { puzzle: "steps", order: 1 }),
    pieceAt(12, "step_tile", [5, 5], { puzzle: "steps", order: 2 }),
    pieceAt(13, "step_tile", [7, 5], { puzzle: "steps", order: 3 }),
    // Across the whole field, right behind the last tile.
    pieceAt(14, "door", [8, 0], { puzzle: "steps" }, { rows: 10 }),
  ]);
  const { player, board, ...actors } = createActors(map, rng, { pieces });
  const walkRightTo = (x: number) => {
    while (player.pos.x < x) {
      const { x: before } = player.pos;
      actors.update(TICK, RIGHT);
      expect(player.pos.x).toBeGreaterThan(before);
    }
  };

  walkRightTo(5.1);
  // A second press of the middle tile would put all of them out.
  for (let ticks = 0; ticks < 30; ticks++) {
    actors.update(TICK, NO_COMMANDS);
  }
  walkRightTo(5.8);
  expect([11, 12, 13].map(board.pressed)).toEqual([true, true, false]);
  walkRightTo(6.9);
  expect(solved()).toBe(false);
  expect(board.doorOpen(14)).toBe(false);

  // On the very tick that it gets there.
  walkRightTo(7);
  expect(solved()).toBe(true);
  walkRightTo(9);
});

it("tells the session on arrival of a puzzle that the map itself has solved", () => {
  const { session, pieces } = newSession();
  const map = field([
    pieceAt(11, "push_block", [2, 2], { puzzle: "blocks" }),
    pieceAt(12, "flower_switch", [2, 2], { puzzle: "blocks" }),
  ]);

  createActors(map, rng, { pieces });

  expect(session.puzzleSolved({ map: "field", id: "blocks" })).toBe(true);
});

it("stops the fox at shallow water until it holds an item to wade with", () => {
  const { session, items, pieces } = newSession();
  const map = field([
    spawnAt(3.5, 5.5),
    itemAt(2, 5.5, { item: "boots" }),
    // Across the whole field.
    pieceAt(5, "shallow_water", [5, 0], {}, { rows: 10 }),
  ]);
  const actors = createActors(map, rng, { items, pieces });

  run(actors, 60, RIGHT);
  // Flush against the water, with half the feet box, 0.375, in front of it.
  expect(actors.player.pos.x).toBeCloseTo(4.625, 9);

  for (let ticks = 0; ticks < 60 && session.itemCount("boots") < 1; ticks++) {
    run(actors, 1, LEFT);
  }
  // On the very tick that it picks them up.
  expect(actors.board.wading()).toBe(true);
  run(actors, 60, RIGHT);
  expect(actors.player.pos.x).toBeGreaterThan(6);

  // With the boots it can also start in the water, as in a saved game.
  const start = new Vec(5.5, 5.5);
  expect(createActors(map, rng, { start, pieces }).player.pos).toEqual(start);
});
