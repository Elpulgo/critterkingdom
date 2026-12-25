import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { afterEach, expect, it, vi } from "vitest";
import { parseEnemies } from "../rules/combat/enemies";
import { Health } from "../rules/combat/health";
import { Regrowth } from "../rules/combat/regrowth";
import { parseSpecies } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import type { Rng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { GameClock } from "../rules/tick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { type Actors, type ActorsFight, createActors } from "./actors";
import { createCompanion } from "./companion";
import { createDayNight } from "./dayNight";
import { sessionItems } from "./sessionItems";
import { sessionPieces } from "./sessionPieces";

const TICK = 1 / 60;

afterEach(() => {
  vi.restoreAllMocks();
});

/** An open field of 10 by 10 cells. The upper rows can be higher ground. */
function field(
  objects: object[] = [],
  highRows = 0,
  props: object[] = [],
): GameMap {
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
      { name: "props", type: "objectgroup", objects: props },
      { name: "objects", type: "objectgroup", objects },
    ],
  });
}

function spawnAt(col: number, row: number) {
  const type = "player_spawn";
  return { id: 1, name: "start", type, x: col * 128, y: row * 128 };
}

/** Villagers draw from it, and pots without holds. */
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
 * A new session that knows berries, planks, boots to wade in, snippers to cut
 * with, keys and lanterns, and the quest "pie" for a berry and a plank, in that
 * order. It keeps the items and the puzzle pieces of the field.
 */
function newSession() {
  const item = (id: string) => ({ id, name: { en: id, sv: id }, icon: id });
  const collect = (id: string) => ({ type: "collect", item: id, count: 1 });
  const catalog = parseCatalog([
    item("berry"),
    item("plank"),
    { ...item("boots"), ability: "wade" },
    { ...item("snippers"), ability: "cut_bramble" },
    item("key"),
    { ...item("lantern"), ability: "light" },
  ]);
  const session = createSession(
    [parseQuest({ id: "pie", steps: [collect("berry"), collect("plank")] })],
    catalog,
  );
  return {
    session,
    items: sessionItems(session, "field"),
    pieces: sessionPieces(session, "field", catalog, []),
  };
}

const RIGHT: Commands = { ...NO_COMMANDS, move: new Vec(1, 0) };
const LEFT: Commands = { ...NO_COMMANDS, move: new Vec(-1, 0) };
const DOWN: Commands = { ...NO_COMMANDS, move: new Vec(0, 1) };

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

/**
 * Wild critters that stand where the test puts them, and the ids of those that
 * the fox met.
 */
function wildAt(...critters: { id: number; pos: Vec }[]) {
  const met: number[] = [];
  const wild = {
    critters: () => critters,
    meet(id: number) {
      met.push(id);
    },
  };
  return { critters, met, wild };
}

// The fox faces down when it arrives on a map.
it("meets the wild critter in front of the fox on paw, instead of swinging the stick", () => {
  const { met, wild } = wildAt(
    { id: 7, pos: new Vec(6, 2.5) },
    { id: 8, pos: new Vec(6, 4.5) },
  );
  const actors = createActors(field([spawnAt(6, 3.5)]), rng, { wild });

  expect(run(actors, 1, PAW)).toEqual([]);

  expect(met).toEqual([8]);
  expect(actors.player.swinging()).toBe(false);
});

it("ends the fox's walk when paw meets a wild critter on the way", () => {
  const { met, wild } = wildAt({ id: 7, pos: new Vec(6, 5) });
  const actors = createActors(field([spawnAt(6, 2)]), rng, { wild });

  // Half a second at 4.5 units a second takes it to (6, 4.25).
  run(actors, 1, { ...NO_COMMANDS, pointer: { point: new Vec(6, 9) } });
  run(actors, 29);
  run(actors, 1, PAW);
  run(actors, 60);

  expect(met).toEqual([7]);
  expect(actors.player.pos.y).toBeCloseTo(4.25, 9);
});

// The fox stands at (6, 3.5) and faces down, to the owl at (6, 5).
it.each([
  {
    name: "a villager over an item and a wild critter as near",
    owlThere: true,
    berryRow: 5,
    wildRow: 5,
    acted: { talkedTo: ["mayor_owl"], berries: 0, met: [] },
  },
  {
    name: "a villager over a wild critter as near, with the item out of reach",
    owlThere: true,
    berryRow: 8,
    wildRow: 5,
    acted: { talkedTo: ["mayor_owl"], berries: 0, met: [] },
  },
  {
    name: "an item over a wild critter as near",
    owlThere: false,
    berryRow: 4.75,
    wildRow: 4.75,
    acted: { talkedTo: [], berries: 1, met: [] },
  },
  {
    name: "a wild critter over a villager and an item further away",
    owlThere: true,
    berryRow: 4.75,
    wildRow: 4.5,
    acted: { talkedTo: [], berries: 0, met: [7] },
  },
])("chooses on paw $name", ({ owlThere, berryRow, wildRow, acted }) => {
  const { session, items } = newSession();
  const { met, wild } = wildAt({ id: 7, pos: new Vec(6, wildRow) });
  const objects = [spawnAt(6, 3.5), itemAt(6, berryRow)];
  const map = field(owlThere ? [...objects, owl] : objects);
  const actors = createActors(map, rng, { items, wild });
  // The speech bubble shows over whom paw talks to, and over nobody else.
  const bubbleOver = actors.pawTarget();

  const talkedTo = run(actors, 1, PAW);

  expect({ talkedTo, berries: session.itemCount("berry"), met }).toEqual(acted);
  expect(bubbleOver?.id).toBe(acted.talkedTo[0]);
});

it("walks the fox to a tapped wild critter, also when it hops on, and meets it on arrival", () => {
  const { items } = newSession();
  const { critters, met, wild } = wildAt({ id: 7, pos: new Vec(5, 5) });
  const map = field([
    spawnAt(1, 5),
    itemAt(9, 9),
    { ...owl, x: 9 * 128, y: 128 },
  ]);
  const actors = createActors(map, rng, { items, wild });
  expect(actors.tapTargets).toMatchObject([
    { id: "mayor_owl", kind: "villager" },
    { kind: "critter", pos: { x: 5, y: 5 } },
    { id: "berry", kind: "item" },
  ]);
  const target = actors.tapTargets[1];

  const pointer = { point: target.pos, target };
  run(actors, 1, { ...NO_COMMANDS, pointer });
  critters[0] = { id: 7, pos: new Vec(6, 5) };
  // 3.5 units to go until it is in reach, at 0.075 units a tick.
  run(actors, 45);
  expect(met).toEqual([]);
  expect(run(actors, 3)).toEqual([]);
  expect(met).toEqual([7]);

  run(actors, 60);
  expect(met).toEqual([7]);
  expect(actors.states(1)[0]).toMatchObject({
    facing: "right",
    walking: false,
  });
});

it("meets nobody when the tapped wild critter left the map before the fox arrives", () => {
  const { critters, met, wild } = wildAt({ id: 7, pos: new Vec(6, 5) });
  const actors = createActors(field([spawnAt(1, 5)]), rng, { wild });
  const [target] = actors.tapTargets;

  const pointer = { point: target.pos, target };
  run(actors, 1, { ...NO_COMMANDS, pointer });
  critters.pop();
  run(actors, 120);

  expect(met).toEqual([]);
  expect(actors.states(1)[0].walking).toBe(false);
});

const house = parseMap(
  JSON.parse(
    await readFile(
      new URL("../../../assets/maps/house.tmj", import.meta.url),
      "utf8",
    ),
  ),
);

it("turns day into night and night into day when paw reaches the bed of the house", () => {
  const dayNight = createDayNight();
  const actors = createActors(house, rng, { onSleep: dayNight.sleep });
  // The bed covers (1, 2) to (2, 4). The fox walks to its side from the door.
  run(actors, 1, { ...NO_COMMANDS, pointer: { point: new Vec(2.5, 3.5) } });
  run(actors, 180);
  run(actors, 5, LEFT);
  expect(dayNight.now()).toBe("day");

  run(actors, 1, PAW);
  expect(dayNight.now()).toBe("night");
  run(actors, 60);
  expect(dayNight.now()).toBe("night");
  run(actors, 1, PAW);
  expect(dayNight.now()).toBe("day");

  expect(actors.player.swinging()).toBe(false);
});

/** A bed of one cell wide and two long, with its top left corner there. */
function bedAt(col: number, row: number) {
  const size = { width: 128, height: 256 };
  return { id: 9, type: "bed", x: col * 128, y: row * 128, ...size };
}

// The fox stands at (6, 3.5) and faces down.
it.each([
  {
    name: "sleeps in the bed in front, with only its near end in reach",
    bed: bedAt(5.5, 4.5),
    acted: { slept: 1, talkedTo: [], berries: 0, met: [], swung: false },
  },
  {
    name: "swings the stick with the bed out of reach",
    bed: bedAt(5.5, 5.1),
    acted: { slept: 0, talkedTo: [], berries: 0, met: [], swung: true },
  },
  {
    name: "swings the stick with the bed behind the fox",
    bed: bedAt(5.5, 1),
    acted: { slept: 0, talkedTo: [], berries: 0, met: [], swung: true },
  },
  {
    name: "talks to a villager in front, even with the bed nearer",
    bed: bedAt(5.5, 4),
    others: [owl],
    acted: {
      slept: 0,
      talkedTo: ["mayor_owl"],
      berries: 0,
      met: [],
      swung: false,
    },
  },
  {
    name: "picks up an item in front, even with the bed nearer",
    bed: bedAt(5.5, 4),
    others: [itemAt(6, 4.75)],
    acted: { slept: 0, talkedTo: [], berries: 1, met: [], swung: false },
  },
  {
    name: "meets a wild critter in front, even with the bed nearer",
    bed: bedAt(5.5, 4),
    critters: [{ id: 7, pos: new Vec(6, 4.75) }],
    acted: { slept: 0, talkedTo: [], berries: 0, met: [7], swung: false },
  },
])("on paw $name", ({ bed, others = [], critters = [], acted }) => {
  const { session, items } = newSession();
  const { met, wild } = wildAt(...critters);
  let slept = 0;
  const map = field([spawnAt(6, 3.5), ...others], 0, [bed]);
  const actors = createActors(map, rng, {
    items,
    wild,
    onSleep() {
      slept++;
    },
  });

  const talkedTo = run(actors, 1, PAW);

  const berries = session.itemCount("berry");
  const swung = actors.player.swinging();
  expect({ slept, talkedTo, berries, met, swung }).toEqual(acted);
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

const UP: Commands = { ...NO_COMMANDS, move: new Vec(0, -1) };

/** Holds the pointer on the ground at (x, y). */
function holdAt(x: number, y: number): Commands {
  return { ...NO_COMMANDS, pointer: { point: new Vec(x, y) } };
}

/** The fox stands flush against the left side of the cell (4, 5). */
const BESIDE_BLOCK = spawnAt(3.625, 5.8125);
const BLOCK = 11;
const block = pieceAt(BLOCK, "push_block", [4, 5]);

it("pushes a block onto its switch and opens the door when the fox leans on it for 0.3 seconds", () => {
  const { session, pieces } = newSession();
  const map = field([
    BESIDE_BLOCK,
    pieceAt(BLOCK, "push_block", [4, 5], { puzzle: "blocks" }),
    pieceAt(12, "flower_switch", [5, 5], { puzzle: "blocks" }),
    pieceAt(13, "door", [8, 5], { puzzle: "blocks" }),
  ]);
  const actors = createActors(map, rng, { pieces });

  run(actors, 17, RIGHT);
  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 4, row: 5 });
  expect(actors.board.doorOpen(13)).toBe(false);

  run(actors, 1, RIGHT);
  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 5, row: 5 });
  expect(actors.board.doorOpen(13)).toBe(true);
  expect(session.puzzleSolved({ map: "field", id: "blocks" })).toBe(true);
});

it.each([
  { name: "lets go for a moment", between: NO_COMMANDS },
  { name: "walks along the block for a moment", between: DOWN },
])("starts the 0.3 seconds over when the fox $name", ({ between }) => {
  const actors = createActors(field([BESIDE_BLOCK, block]), rng);

  run(actors, 10, RIGHT);
  run(actors, 1, between);
  run(actors, 10, RIGHT);

  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 4, row: 5 });
});

it("starts the 0.3 seconds over when the fox turns to another block", () => {
  // In the corner between a block on its right and one below it.
  const map = field([
    spawnAt(3.625, 6),
    block,
    pieceAt(12, "push_block", [3, 6]),
  ]);
  const { board, ...actors } = createActors(map, rng);

  run({ board, ...actors }, 10, RIGHT);
  run({ board, ...actors }, 10, DOWN);

  expect([BLOCK, 12].map(board.blockCell)).toEqual([
    { col: 4, row: 5 },
    { col: 3, row: 6 },
  ]);
});

it("does not push a block that the fox only slides along", () => {
  const map = field([spawnAt(3.625, 5.2), block]);
  const actors = createActors(map, rng);

  // One tick to face the block, and a third of a second alongside it.
  run(actors, 1, RIGHT);
  run(actors, 20, { ...NO_COMMANDS, move: new Vec(1, 1).normalized() });

  expect(actors.player.facing).toBe("right");
  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 4, row: 5 });
});

it("pushes no block while something else stops the fox too", () => {
  // The feet box reaches from the row of the block into that of the mushroom.
  const map = field([
    spawnAt(3.625, 6.25),
    block,
    pieceAt(12, "mushroom", [4, 6], {
      puzzle: "lights",
      order: 1,
      colour: "red",
    }),
  ]);
  const actors = createActors(map, rng);

  run(actors, 60, RIGHT);

  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 4, row: 5 });
});

/** Shallow water along both sides of the row or the column of the cell (4, 5). */
const ALONG_ROW = [
  pieceAt(21, "shallow_water", [0, 4], {}, { cols: 10 }),
  pieceAt(22, "shallow_water", [0, 6], {}, { cols: 10 }),
];
const ALONG_COLUMN = [
  pieceAt(21, "shallow_water", [3, 0], {}, { rows: 10 }),
  pieceAt(22, "shallow_water", [5, 0], {}, { rows: 10 }),
];

it.each([
  { way: "right", water: ALONG_ROW, spot: [3.5, 5.8125], to: [5, 5] },
  { way: "left", water: ALONG_ROW, spot: [5.5, 5.8125], to: [3, 5] },
  { way: "down", water: ALONG_COLUMN, spot: [4.5, 4.8125], to: [4, 6] },
  { way: "up", water: ALONG_COLUMN, spot: [4.5, 6.8125], to: [4, 4] },
])(
  "pushes a block $way in a passage while the pointer is held on it",
  ({ water, spot: [x, y], to: [col, row] }) => {
    // It starts where the walk to the block ends: in the middle of the cell next
    // to it, a little short of it.
    const map = field([spawnAt(x, y), block, ...water]);
    const actors = createActors(map, rng);

    run(actors, 17, holdAt(4.5, 5.5));
    expect(actors.board.blockCell(BLOCK)).toEqual({ col: 4, row: 5 });
    run(actors, 1, holdAt(4.5, 5.5));
    expect(actors.board.blockCell(BLOCK)).toEqual({ col, row });
  },
);

it("pushes a block one cell on paw, and does not swing at one that cannot move", () => {
  const map = field([BESIDE_BLOCK, block, pieceAt(12, "pot", [6, 5])]);
  const actors = createActors(map, rng);

  run(actors, 1, RIGHT);
  run(actors, 1, PAW);
  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 5, row: 5 });

  run(actors, 1, PAW);
  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 5, row: 5 });
  expect(actors.player.swinging()).toBe(false);
});

it("lights a mushroom on paw, and opens the door after three in the painting's order", () => {
  const { session, pieces } = newSession();
  const mushroom = (
    id: number,
    cell: [number, number],
    order: number,
    colour: string,
  ) => pieceAt(id, "mushroom", cell, { puzzle: "lights", order, colour });
  const map = field([
    // In the middle of the cell (5, 5).
    spawnAt(5.5, 5.8125),
    mushroom(11, [5, 4], 1, "red"),
    mushroom(12, [4, 5], 2, "blue"),
    mushroom(13, [6, 5], 3, "yellow"),
    pieceAt(14, "door", [8, 8], { puzzle: "lights" }),
  ]);
  const actors = createActors(map, rng, { pieces });
  const { board, player } = actors;
  const lit = () => [11, 12, 13].map(board.lit);
  const pawTo = (side: Commands) => {
    run(actors, 1, side);
    run(actors, 1, PAW);
    expect(player.swinging()).toBe(false);
  };

  pawTo(UP);
  expect(lit()).toEqual([true, false, false]);
  pawTo(LEFT);
  expect(lit()).toEqual([true, true, false]);
  expect(board.doorOpen(14)).toBe(false);
  pawTo(RIGHT);
  expect(lit()).toEqual([true, true, true]);
  expect(board.doorOpen(14)).toBe(true);
  expect(session.puzzleSolved({ map: "field", id: "lights" })).toBe(true);

  // A mushroom of a solved puzzle still takes the paw.
  pawTo(LEFT);
  expect(lit()).toEqual([true, true, true]);
});

it("opens a key door on paw for one key, and leaves it shut without one", () => {
  const { session, pieces } = newSession();
  const map = field([
    spawnAt(3.5, 5.5),
    // The middle of the door is out of reach, but its nearest cell is not.
    pieceAt(14, "door", [4, 0], { key: true }, { rows: 10 }),
  ]);
  const actors = createActors(map, rng, { pieces });

  run(actors, 10, RIGHT);
  run(actors, 1, PAW);
  expect(actors.board.doorOpen(14)).toBe(false);
  expect(actors.player.swinging()).toBe(false);

  session.give("key");
  session.give("key");
  run(actors, 1, PAW);
  expect(actors.board.doorOpen(14)).toBe(true);
  expect(session.itemCount("key")).toBe(1);
  expect(session.doorOpened({ map: "field", objectId: 14 })).toBe(true);
  run(actors, 60, RIGHT);
  expect(actors.player.pos.x).toBeGreaterThan(5);
});

it("cuts a bramble on paw only with the snippers held, and the session remembers it", () => {
  const { session, pieces } = newSession();
  // Right below the fox, which faces down when it arrives.
  const map = field([spawnAt(7.5, 6.5), bramble]);
  const actors = createActors(map, rng, { pieces });
  const cut = () => session.brambleCut({ map: "field", objectId: 3 });

  run(actors, 1, PAW);
  expect(actors.board.brambleStanding(3)).toBe(true);
  expect(cut()).toBe(false);
  expect(actors.player.swinging()).toBe(false);

  session.give("snippers");
  run(actors, 1, PAW);
  expect(actors.board.brambleStanding(3)).toBe(false);
  expect(cut()).toBe(true);
});

it.each([
  { pot: "that holds a key", holds: { holds: "key" }, left: "key", count: 1 },
  { pot: "without holds", holds: {}, left: "berry", count: 2 },
])(
  "gives $count $left for a pot $pot that is lifted on two visits",
  ({ holds, left, count }) => {
    const { session, items } = newSession();
    const map = field([BESIDE_BLOCK, pieceAt(15, "pot", [4, 5], holds)]);

    for (let visit = 0; visit < 2; visit++) {
      const actors = createActors(map, rng, {
        items,
        potDrops: [{ item: "berry", chance: 1 }],
      });
      run(actors, 1, RIGHT);
      run(actors, 1, PAW);
      expect(actors.potStands(15)).toBe(false);
      run(actors, 60, RIGHT);
      expect(actors.player.pos.x).toBeGreaterThan(5);
    }

    expect(session.itemCount(left)).toBe(count);
  },
);

it("talks on paw to a villager in front of the fox, even with a block nearer", () => {
  const map = field([spawnAt(6, 3.5), owl, pieceAt(11, "push_block", [6, 4])]);
  const actors = createActors(map, rng);

  expect(run(actors, 1, PAW)).toEqual(["mayor_owl"]);

  expect(actors.board.blockCell(11)).toEqual({ col: 6, row: 4 });
});

it.each([
  { change: "cuts a bramble", obstacle: pieceAt(3, "bramble", [6, 5]) },
  {
    change: "opens a key door",
    obstacle: pieceAt(3, "door", [6, 5], { key: true }),
  },
  { change: "lifts a pot", obstacle: pieceAt(3, "pot", [6, 5]) },
  {
    change: "pushes a block off it",
    obstacle: pieceAt(3, "push_block", [6, 5]),
    x: 6.5,
  },
  {
    change: "cuts a bramble while the pointer is held",
    obstacle: pieceAt(3, "bramble", [6, 5]),
    held: true,
  },
])(
  "takes the way that opens to the tapped spot when the fox $change",
  ({ obstacle, held = false, x = 8.5 }) => {
    const { session, pieces } = newSession();
    session.give("snippers");
    session.give("key");
    // While the obstacle stands, the only way past it is by the bottom row.
    const map = field([
      spawnAt(5.5, 5.5),
      pieceAt(5, "shallow_water", [6, 0], {}, { rows: 5 }),
      obstacle,
      pieceAt(6, "shallow_water", [6, 6], {}, { rows: 3 }),
    ]);
    const actors = createActors(map, rng, { pieces });
    const tap = holdAt(x, 5.75);

    run(actors, 1, RIGHT);
    // The walk begins on the same tick as the paw.
    run(actors, 1, { ...tap, paw: true });
    // Under 5 units at 0.075 a tick. The way by the bottom row is over 9.
    run(actors, 65, held ? tap : NO_COMMANDS);

    expect(actors.player.pos.x).toBeCloseTo(x, 9);
    expect(actors.player.pos.y).toBeCloseTo(5.75, 9);
  },
);

it.each([
  { item: "boots", type: "shallow_water", needs: {} },
  { item: "lantern", type: "gate", needs: { needs: "light" } },
])(
  "walks through the $type to the held spot once the fox picks up the $item that opens it on the way",
  ({ item, type, needs }) => {
    const { session, items, pieces } = newSession();
    const map = field([
      spawnAt(5.5, 5.5),
      itemAt(5.5, 6.5, { item }),
      // All but the bottom row, by which the fox goes round it at first.
      pieceAt(5, type, [6, 0], needs, { rows: 9 }),
    ]);
    const actors = createActors(map, rng, { items, pieces });

    // Under 5 units at 0.075 a tick. The way by the bottom row is over 9.
    run(actors, 65, holdAt(8.5, 5.5));

    expect(session.itemCount(item)).toBe(1);
    expect(actors.player.pos.x).toBeCloseTo(8.5, 9);
    expect(actors.player.pos.y).toBeCloseTo(5.5, 9);
  },
);

/** A gate across the whole field, on column 6, that opens for a lantern. */
const GATE = 7;
const gate = pieceAt(GATE, "gate", [6, 0], { needs: "light" }, { rows: 10 });

it("lets the fox arrive on the near side of a closed gate when the entrance is on the far side", () => {
  const { session, pieces } = newSession();
  const map = field([spawnAt(2, 5.5), gate]);
  // The left side of the feet box is in the gate.
  const entrance = new Vec(7.25, 5.5);
  const arrive = () => createActors(map, rng, { entrance, pieces });

  expect(Math.floor(arrive().player.pos.x)).toBe(5);

  session.give("lantern");
  expect(arrive().player.pos).toEqual(entrance);
});

it("closes a gate behind the fox, and not on it, when the lantern is gone", () => {
  const { session, pieces } = newSession();
  session.give("lantern");
  const map = field([spawnAt(2, 5.5), gate]);
  const actors = createActors(map, rng, { start: new Vec(6.5, 5.5), pieces });

  session.spend("lantern");
  run(actors, 1);
  expect(actors.gateClosed(GATE)).toBe(false);

  run(actors, 30, RIGHT);
  expect(actors.gateClosed(GATE)).toBe(true);
  run(actors, 30, LEFT);
  // Flush against the gate, with half the feet box, 0.375, in front of it.
  expect(actors.player.pos.x).toBeCloseTo(7.375, 9);
});

/** Reads one of the game's own files, such as "data/items.json". */
function shipped(name: string): unknown {
  const assets = new URL("../../../assets/", import.meta.url);
  return JSON.parse(readFileSync(new URL(name, assets), "utf8"));
}

/**
 * The shipped puzzle map with a new session, and the fox at start. It has a pot
 * without holds on cell (22, 4), one with a key on (25, 6) and one with a heart
 * on (27, 8). A pot without holds always leaves a berry here.
 */
function puzzleRoom(start: Vec, fight?: ActorsFight) {
  const catalog = parseCatalog(shipped("data/items.json"));
  const session = createSession([], catalog);
  const actors = createActors(parseMap(shipped("maps/puzzle_test.tmj")), rng, {
    start,
    items: sessionItems(session, "puzzle_test"),
    potDrops: [{ item: "berry", chance: 1 }],
    fight,
  });
  const targetAt = (x: number, y: number) =>
    actors.tapTargets.find(({ pos }) => pos.x === x && pos.y === y);
  /** Taps what is there, and gives the fox time to walk to it. */
  function tap(x: number, y: number) {
    const target = targetAt(x, y);
    const pointer = { point: new Vec(x, y), target };
    run(actors, 1, { ...NO_COMMANDS, pointer });
    run(actors, 120);
  }
  return {
    actors,
    session,
    targetAt,
    tap,
    held: () => session.inventory().items(),
  };
}

it.each([
  { pot: "that holds a key", at: [25.5, 6.5], left: "key" },
  { pot: "without holds", at: [22.5, 4.5], left: "berry" },
])(
  "lifts a pot $pot on paw and leaves the $left on its cell, for the fox to walk over",
  ({ at: [x, y], left }) => {
    const { actors, session, targetAt, held } = puzzleRoom(
      new Vec(x + 1, y + 0.3),
    );
    // The pot stops the fox, which then faces it.
    run(actors, 30, LEFT);
    expect(actors.player.pos.x).toBeCloseTo(x + 0.875, 9);
    expect(targetAt(x, y)?.kind).toBe("pot");

    run(actors, 1, PAW);

    expect(targetAt(x, y)).toMatchObject({ id: left, kind: "item" });
    expect(actors.player.swinging()).toBe(false);
    expect(held()).toEqual([]);

    run(actors, 30, LEFT);
    run(actors, 30, RIGHT);

    expect(session.itemCount(left)).toBe(1);
    expect(held()).toHaveLength(1);
    expect(targetAt(x, y)).toBeUndefined();
  },
);

it("walks the fox to a tapped pot and lifts it, and a heart it left is picked up as no item", () => {
  // Stands in for the browser's console, where an item that is a mistake lands.
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { actors, targetAt, tap, held } = puzzleRoom(new Vec(24.5, 8.5));

  tap(27.5, 8.5);
  expect(targetAt(27.5, 8.5)).toMatchObject({ id: "heart", kind: "item" });
  // It stopped within reach, and has not walked over the heart.
  expect(actors.player.pos.x).toBeLessThan(26.5);

  tap(27.5, 8.5);
  expect(targetAt(27.5, 8.5)).toBeUndefined();
  expect(held()).toEqual([]);
  expect(logged).not.toHaveBeenCalled();
});

const definitions = parseEnemies(shipped("data/enemies.json"));

/** The fight of a fox with a stick and all its 3 petals, for explorers. */
function newFight(weapon = "stick") {
  const clock = new GameClock();
  const health = new Health(clock.now);
  const defeats: string[] = [];
  const fight: ActorsFight = {
    definitions,
    preset: "explorer",
    health,
    regrowth: new Regrowth(health),
    clock,
    weapon: () => weapon,
    onDefeat: (enemyId) => defeats.push(enemyId),
    paused: () => false,
  };
  return { fight, health, defeats };
}

function enemyAt(col: number, row: number, enemy = "sulky_slime", id = 9) {
  const properties = [{ name: "enemy", type: "string", value: enemy }];
  return { id, type: "enemy", x: col * 128, y: row * 128, properties };
}

/** A roll that no drop of an enemy hits, one for a heart only, and for both. */
const NO_DROP: Rng = () => 0.9;
const HEART_DROP: Rng = () => 0.3;
const HEART_AND_BERRY_DROP: Rng = () => 0.1;

it("turns a swing on paw to the enemy a little off the way the fox faces, and hits it", () => {
  const { fight, defeats } = newFight();
  // 1.74 units away along (20/29, 21/29). A swing straight down misses it.
  const map = field([spawnAt(4, 6), enemyAt(5.2, 7.26)]);
  const actors = createActors(map, NO_DROP, { fight });

  run(actors, 1, PAW);

  expect(actors.player.swingDir().x).toBeCloseTo(20 / 29, 9);
  expect(actors.player.swingDir().y).toBeCloseTo(21 / 29, 9);
  run(actors, 15);
  expect(defeats).toEqual(["sulky_slime"]);
});

it("swings straight ahead on paw, past a defeated enemy that runs off close by", () => {
  const { fight, defeats } = newFight();
  const map = field([spawnAt(4, 6), enemyAt(4.6, 6.8)]);
  const actors = createActors(map, NO_DROP, { fight });
  run(actors, 1, PAW);
  // The hold of the hit and the rest of the swing.
  run(actors, 3 + 14);
  expect(defeats).toEqual(["sulky_slime"]);

  run(actors, 1, PAW);

  expect(actors.enemyStates(1)).toHaveLength(1);
  expect(actors.player.swinging()).toBe(true);
  expect(actors.player.swingDir()).toEqual(new Vec(0, 1));
});

it("talks on paw to a villager in front of the fox, even with an enemy nearer", () => {
  const { fight, defeats } = newFight();
  const map = field([spawnAt(4.5, 5), owl, enemyAt(5.6, 5)]);
  const actors = createActors(map, NO_DROP, { fight });
  run(actors, 1, RIGHT);

  expect(run(actors, 1, PAW)).toEqual(["mayor_owl"]);
  expect(actors.player.swinging()).toBe(false);
  run(actors, 15);
  expect(defeats).toEqual([]);
});

it("does what paw and a short tap ask for while a hit holds everybody still, right after the hold", () => {
  const { fight, health } = newFight();
  const map = field([spawnAt(4, 6), enemyAt(4, 7)]);
  const actors = createActors(map, HEART_DROP, { fight });
  health.hit(1);
  // The swing hits on the tick it starts, and the hold is the next 3 ticks.
  run(actors, 1, PAW);

  run(actors, 1, { ...PAW, pointer: { point: new Vec(1, 6) } });
  run(actors, 2);
  expect(health.petals()).toBe(2);

  run(actors, 1);
  // Paw picked up the heart in front of the fox.
  expect(health.petals()).toBe(3);
  run(actors, 90);
  expect(actors.player.pos.x).toBeCloseTo(1, 9);
});

it.each([
  { petals: 2, healed: 3 },
  { petals: 3, healed: 3 },
])(
  "heals a petal with a heart that an enemy dropped, from $petals to $healed of 3",
  ({ petals, healed }) => {
    const { fight, health } = newFight();
    const { session, items } = newSession();
    const map = field([spawnAt(4, 6), enemyAt(4, 7)]);
    const actors = createActors(map, HEART_DROP, { fight, items });
    health.hit(3 - petals);
    run(actors, 1, PAW);
    // The swing is over, and the fox has not walked over the heart yet.
    run(actors, 18);
    expect(actors.tapTargets).toMatchObject([
      { id: "heart", kind: "item", pos: { x: 4, y: 7 } },
    ]);
    expect(health.petals()).toBe(petals);

    run(actors, 10, DOWN);

    expect(health.petals()).toBe(healed);
    expect(actors.tapTargets).toEqual([]);
    expect(session.inventory().items()).toEqual([]);
  },
);

it("gives the player the berry that an enemy dropped beside a heart", () => {
  const { fight } = newFight();
  const { session, items } = newSession();
  const map = field([spawnAt(4, 6), enemyAt(4, 7)]);
  const actors = createActors(map, HEART_AND_BERRY_DROP, { fight, items });
  run(actors, 1, PAW);
  run(actors, 18);
  expect(session.itemCount("berry")).toBe(0);

  run(actors, 30, DOWN);

  expect(session.itemCount("berry")).toBe(1);
  expect(actors.drops).toEqual([]);
  // One sparkle of 6 particles, for the berry.
  const sparkles = actors.particles.filter(({ kind }) => kind === "sparkle");
  expect(sparkles).toHaveLength(6);
});

it.each([
  { petals: 2, healed: 3 },
  { petals: 3, healed: 3 },
])(
  "heals a petal with a heart that a pot left, from $petals to $healed of 3",
  ({ petals, healed }) => {
    const { fight, health } = newFight();
    const { actors, tap, targetAt } = puzzleRoom(new Vec(24.5, 8.5), fight);
    health.hit(3 - petals);

    tap(27.5, 8.5);
    expect(targetAt(27.5, 8.5)?.id).toBe("heart");
    expect(health.petals()).toBe(petals);
    tap(27.5, 8.5);

    expect(health.petals()).toBe(healed);
    expect(actors.leftByPot(17)).toBeUndefined();
  },
);

/** A pot to the left of the fox that stands BESIDE_BLOCK. */
const POT = 21;
const potOnTheLeft = pieceAt(POT, "pot", [2, 5]);

/** Lets the fox lift that pot and turn to the right, up to what is there. */
function liftOnTheLeft(actors: Actors) {
  run(actors, 10, LEFT);
  run(actors, 1, PAW);
  expect(actors.board.carriedPot()).toBe(POT);
  run(actors, 4, RIGHT);
}

it.each([
  {
    front: "a villager",
    objects: [{ ...owl, x: 4.6 * 128, y: 5.8125 * 128 }],
    next: { talkedTo: ["mayor_owl"], swings: false, block: undefined },
  },
  {
    front: "a block",
    objects: [block],
    next: { talkedTo: [], swings: false, block: { col: 5, row: 5 } },
  },
  {
    front: "nothing",
    objects: [],
    next: { talkedTo: [], swings: true, block: undefined },
  },
])(
  "only throws the carried pot on paw with $front in front, which the next paw is for",
  ({ objects, next }) => {
    const map = field([BESIDE_BLOCK, potOnTheLeft, ...objects]);
    const actors = createActors(map, rng);
    const { board, player } = actors;
    const paw = () => ({
      talkedTo: run(actors, 1, PAW),
      swings: player.swinging(),
      block: board.blockCell(BLOCK),
    });
    liftOnTheLeft(actors);
    // No bubble over a villager that paw does not talk to now.
    expect(actors.pawTarget()).toBeUndefined();
    const unmoved = board.blockCell(BLOCK);

    expect(paw()).toEqual({ talkedTo: [], swings: false, block: unmoved });
    expect(board.carriedPot()).toBeUndefined();

    expect(paw()).toEqual(next);
  },
);

it("pushes no block by leaning on it while the fox carries a pot", () => {
  const actors = createActors(field([BESIDE_BLOCK, potOnTheLeft, block]), rng);
  liftOnTheLeft(actors);

  run(actors, 60, RIGHT);

  expect(actors.board.blockCell(BLOCK)).toEqual({ col: 4, row: 5 });
  expect(actors.board.carriedPot()).toBe(POT);
});

it("throws a pot over an enemy, which it does nothing to", () => {
  const { fight, defeats } = newFight();
  // The slime stands 1.4 units into the 2.5 that the pot flies.
  const map = field([
    spawnAt(4.5, 5.9),
    pieceAt(POT, "pot", [4, 6]),
    enemyAt(4.5, 7.3),
  ]);
  const actors = createActors(map, NO_DROP, { fight });
  run(actors, 1, PAW);

  run(actors, 1, PAW);
  let ticks = 1;
  while (actors.board.thrownPot()) {
    run(actors, 1);
    ticks++;
  }

  expect(ticks).toBe(15);
  expect(defeats).toEqual([]);
  expect(actors.enemyStates(1)).toMatchObject([{ defeated: false, flash: 0 }]);
});

it("draws the carried pot over the fox's head, and the thrown one sinking to the ground", () => {
  const map = field([spawnAt(4.5, 5.9), pieceAt(POT, "pot", [4, 6])], 10);
  const actors = createActors(map, rng);
  expect(actors.potsInAir(1, 1.2)).toEqual([]);
  run(actors, 1, PAW);
  run(actors, 2, RIGHT);

  // Halfway through a step of 0.075, on ground that is 0.5 high.
  const [carried] = actors.potsInAir(0.5, 1.2);
  expect(carried.x).toBeCloseTo(4.6125, 9);
  expect(carried.y).toBeCloseTo(1.7, 9);
  expect(carried.z).toBeCloseTo(5.9, 9);

  run(actors, 1, PAW);
  run(actors, 2);

  // Halfway through the third of its 15 steps of 1/6: a sixth of the way down.
  const [thrown, ...others] = actors.potsInAir(0.5, 1.2);
  expect(others).toEqual([]);
  expect(thrown.x).toBeCloseTo(4.65 + 2.5 / 6, 9);
  expect(thrown.y).toBeCloseTo(1.5, 9);
  expect(thrown.z).toBeCloseTo(5.9, 9);
});

it("lets the napping fox do nothing, and wakes it at the entrance with every pot standing again", () => {
  const { fight, health } = newFight();
  const start = new Vec(24.5, 4.8);
  const { actors, session, tap } = puzzleRoom(start, fight);
  tap(22.5, 4.5);
  expect(actors.leftByPot(15)).toBe("berry");
  // It loses its last petal within reach of the berry, with room to walk on.
  const asleep = new Vec(22.5, 4.8);
  actors.player.place(asleep);
  health.hit(3);

  // It naps for 1.5 seconds, while the child tries everything.
  const pointer = { point: new Vec(20.5, 5.5) };
  run(actors, 90, { move: new Vec(1, 0), paw: true, backpack: false, pointer });
  expect(actors.player.pos).toEqual(asleep);
  expect(actors.player.swinging()).toBe(false);
  expect(actors.leftByPot(15)).toBe("berry");

  run(actors, 1, { ...NO_COMMANDS, pointer });

  expect(health.petals()).toBe(3);
  expect(actors.player.pos).toEqual(start);
  // It is drawn there at once, and does not glide there.
  expect(actors.states(0.5)[0].position).toMatchObject({ x: 24.5, z: 4.8 });
  expect(actors.potStands(15)).toBe(true);
  expect(actors.leftByPot(15)).toBeUndefined();

  // The finger that is still down since the nap does not lead the fox away.
  run(actors, 30, { ...NO_COMMANDS, pointer });
  expect(actors.player.pos).toEqual(start);
  // The pot is in the way again, and can be lifted again.
  run(actors, 60, LEFT);
  expect(actors.player.pos.x).toBeCloseTo(23.375, 9);
  run(actors, 1, PAW);
  expect(actors.leftByPot(15)).toBe("berry");
  expect(session.itemCount("berry")).toBe(0);
});

it("has the companion wake at the fox's feet, instead of where the fox fell asleep", () => {
  const { fight, health } = newFight();
  const { session } = newSession();
  const species = parseSpecies(shipped("critters.json"));
  session.setSpecies(species.map(({ id }) => id));
  session.unlockSticker("frog");
  session.setCompanion("frog");
  const map = field([spawnAt(2, 6)]);
  const actors = createActors(map, rng, {
    fight,
    onWake: () => companion.place(actors.player.pos),
  });
  const companion = createCompanion(session, actors.player.pos, {
    map,
    species,
  });
  actors.player.place(new Vec(9, 6));
  companion.update(actors.player.pos);
  health.hit(3);

  while (health.napping()) {
    run(actors, 1);
    companion.update(actors.player.pos);
  }

  expect(actors.player.pos).toEqual(new Vec(2, 6));
  // It is drawn there at once, and does not glide there.
  expect(companion.state(0.5)?.position).toMatchObject({ x: 2, z: 6 });
});

it("stops the walk that the fox was on when it falls asleep", () => {
  const { fight, health } = newFight();
  const actors = createActors(field([spawnAt(4, 6)]), rng, { fight });
  run(actors, 1, { ...NO_COMMANDS, pointer: { point: new Vec(9, 6) } });
  health.hit(3);
  const { x } = actors.player.pos;

  run(actors, 60);

  expect(actors.player.pos.x).toBe(x);
});

it("tells how to draw each enemy, by its marker, until it has run off and again after a nap", () => {
  const { fight, health } = newFight();
  const slime = enemyAt(4, 7, "sulky_slime", 12);
  const bee = enemyAt(9, 1, "buzzy_bee", 11);
  const map = field([spawnAt(4, 6), slime, bee]);
  const actors = createActors(map, NO_DROP, { fight });
  const drawn = (id: number) =>
    actors.enemyStates(1).find(({ objectId }) => objectId === id);

  run(actors, 1);
  expect(drawn(12)).toEqual({
    objectId: 12,
    enemyId: "sulky_slime",
    position: { x: 4, y: 0, z: 7 },
    facing: "up",
    walking: false,
    phase: "telegraph",
    defeated: false,
    asleep: false,
    flash: 0,
  });

  run(actors, 1, PAW);
  expect(drawn(12)).toMatchObject({ defeated: true, flash: 1 });

  // The 3 ticks of the hold, and half a second of the run-off at 3.75 a second.
  run(actors, 3 + 30);
  expect(drawn(12)).toMatchObject({ facing: "down", walking: true, flash: 0 });
  expect(drawn(12)?.position.z).toBeCloseTo(8.875, 9);
  run(actors, 30);
  expect(drawn(12)).toBeUndefined();

  health.hit(3);
  run(actors, 91);
  expect(actors.enemyStates(0.5)[0]).toMatchObject({
    objectId: 12,
    position: { x: 4, z: 7 },
    defeated: false,
  });
});

it("tells the fox's action: a nap before a swing, and a swing before being hurt", () => {
  const { fight, health } = newFight();
  const actors = createActors(field([spawnAt(4, 6)]), rng, { fight });
  expect(actors.action()).toBeUndefined();

  health.hit(1);
  run(actors, 30);
  expect(actors.action()).toEqual({ name: "hurt", seconds: 0.5 });

  run(actors, 6, PAW);
  expect(actors.action()?.name).toBe("swing");
  // The swing starts and takes its first step on the same tick.
  expect(actors.action()?.seconds).toBeCloseTo(0.1, 9);

  run(actors, 24);
  expect(actors.action()).toBeUndefined();

  run(actors, 1, PAW);
  health.hit(2);
  run(actors, 3);
  expect(actors.action()?.name).toBe("nap");
  expect(actors.action()?.seconds).toBeCloseTo(0.05, 9);
});

it("tells where the fox's swing is and how far it has got, until it ends or the fox naps", () => {
  const { fight, health } = newFight();
  const actors = createActors(field([spawnAt(4, 6)]), rng, { fight });
  expect(actors.swing).toBeUndefined();

  // The swing starts and takes its first of 15 steps on the same tick.
  run(actors, 1, PAW);
  run(actors, 2);
  expect(actors.swing).toEqual({
    origin: { x: 4, y: 5.5 },
    dir: { x: 0, y: 1 },
    progress: expect.closeTo(0.2, 9),
  });
  run(actors, 12);
  expect(actors.swing).toBeUndefined();

  run(actors, 1, PAW);
  health.hit(3);
  expect(actors.swing).toBeUndefined();
});

it("tells where the wand's sparkle is", () => {
  const { fight } = newFight("sparkle_wand");
  const actors = createActors(field([spawnAt(4, 6)]), rng, { fight });

  run(actors, 1, PAW);
  run(actors, 15);

  // Down from the middle of the body, for 16 ticks at 5.625 units a second.
  expect(actors.shots).toEqual([new Vec(4, 7)]);
});

it("tells where a mushroom's spores are, and takes no other attack for one", () => {
  const { fight } = newFight();
  const mushroom = enemyAt(4, 9, "grumpy_mushroom", 10);
  const map = field([spawnAt(4, 6), enemyAt(2, 6), mushroom]);
  const actors = createActors(map, NO_DROP, { fight });

  // The slime is about to land, and the spores have flown for 12 ticks at
  // 1.5625 units a second.
  run(actors, 67);

  expect(actors.enemyStates(1).map(({ phase }) => phase)).toEqual([
    "attack",
    "attack",
  ]);
  expect(
    actors.spores.map(({ x, y }) => [
      Number(x.toFixed(9)),
      Number(y.toFixed(9)),
    ]),
  ).toEqual([
    [4, 8.1875],
    [4, 8.8125],
    [3.6875, 8.5],
    [4.3125, 8.5],
  ]);
});

/** Taps the first enemy of the map, for one tick. */
function tapEnemy(actors: Actors) {
  const target = actors.tapTargets.find(({ kind }) => kind === "enemy")!;
  const pointer = { point: target.pos, target };
  run(actors, 1, { ...NO_COMMANDS, pointer });
}

/** Lets some ticks pass without input. Returns how many swings start in them. */
function swingsIn(actors: Actors, ticks: number): number {
  let swings = 0;
  for (let i = 0; i < ticks; i++) {
    const before = actors.player.swinging();
    run(actors, 1);
    swings += Number(actors.player.swinging() && !before);
  }
  return swings;
}

it("walks the fox up to a tapped thistle beast and swings straight at it until it is defeated", () => {
  const { fight, defeats } = newFight();
  const beast = enemyAt(6, 5, "thistle_beast");
  const map = field([beast, spawnAt(1, 3), { ...owl, y: 9 * 128 }]);
  const actors = createActors(map, NO_DROP, { fight });
  expect(actors.tapTargets).toMatchObject([
    { id: "mayor_owl", kind: "villager" },
    { id: "thistle_beast", kind: "enemy", pos: { x: 6, y: 5 } },
  ]);

  tapEnemy(actors);
  // A swing along (5, 2) / sqrt(29) reaches it from 1.501 units away, which is
  // 52 ticks of 0.075 units into the way of 5.385.
  expect(swingsIn(actors, 51)).toBe(0);
  expect(swingsIn(actors, 1)).toBe(1);
  expect(actors.player.pos.x).toBeCloseTo(1 + (3.9 * 5) / Math.sqrt(29), 9);
  expect(actors.player.swingDir().x).toBeCloseTo(0.928477, 6);
  expect(actors.player.swingDir().y).toBeCloseTo(0.371391, 6);
  const stoodAt = actors.player.pos;

  // It takes two hits, and nothing is left to swing at after the second.
  expect(swingsIn(actors, 120)).toBe(1);

  expect(defeats).toEqual(["thistle_beast"]);
  expect(actors.player.pos).toEqual(stoodAt);
  expect(actors.tapTargets).toMatchObject([{ id: "mayor_owl" }]);
});

it("follows a tapped pinecone that rolls away, and swings at it until it is defeated while dizzy", () => {
  const { fight, defeats } = newFight();
  const map = field([spawnAt(1, 5), enemyAt(6, 5, "rolling_pinecone")]);
  const actors = createActors(map, NO_DROP, { fight });

  tapEnemy(actors);
  run(actors, 600);

  expect(defeats).toEqual(["rolling_pinecone"]);
});

it("stops swinging at a tapped enemy for good once the player steers", () => {
  const { fight, defeats } = newFight();
  const map = field([spawnAt(4, 5), enemyAt(5.2, 5, "thistle_beast")]);
  const actors = createActors(map, NO_DROP, { fight });
  tapEnemy(actors);
  expect(actors.player.swinging()).toBe(true);
  // The hold of the hit, in which nobody hears the player.
  run(actors, 3);

  // The fox stands still during its swing, so the beast stays in reach.
  run(actors, 1, LEFT);

  expect(swingsIn(actors, 60)).toBe(0);
  expect(defeats).toEqual([]);
});

it("does not go on after a tapped enemy when the fox wakes from a nap", () => {
  const { fight, health } = newFight();
  const map = field([spawnAt(0.5, 5), enemyAt(9.5, 5, "thistle_beast")]);
  const actors = createActors(map, NO_DROP, { fight });
  tapEnemy(actors);
  // It falls asleep during its first swing at the beast, which takes two. The
  // beast's charge ends far from where the fox wakes.
  expect(swingsIn(actors, 101)).toBe(1);
  health.hit(3);

  // The hold of the hit, and then the nap of 1.5 seconds.
  run(actors, 3 + 91);
  expect(health.petals()).toBe(3);

  expect(swingsIn(actors, 60)).toBe(0);
  expect(actors.player.pos).toEqual(new Vec(0.5, 5));
});

it("leaves a tapped enemy alone once paw starts a conversation beside it", () => {
  const { fight, defeats } = newFight();
  const beast = enemyAt(5.6, 5, "thistle_beast");
  const map = field([spawnAt(4.5, 5), owl, beast]);
  const actors = createActors(map, NO_DROP, { fight });
  tapEnemy(actors);
  run(actors, 3);

  expect(run(actors, 1, PAW)).toEqual(["mayor_owl"]);

  expect(swingsIn(actors, 60)).toBe(0);
  expect(defeats).toEqual([]);
});

it("leaves a tapped enemy alone once paw meets a wild critter beside it", () => {
  const { fight, defeats } = newFight();
  const { met, wild } = wildAt({ id: 7, pos: new Vec(5.25, 5) });
  const beast = enemyAt(5.6, 5, "thistle_beast");
  const map = field([spawnAt(4.5, 5), beast]);
  const actors = createActors(map, NO_DROP, { fight, wild });
  tapEnemy(actors);
  run(actors, 3);

  run(actors, 1, PAW);

  expect(met).toEqual([7]);
  expect(swingsIn(actors, 60)).toBe(0);
  expect(defeats).toEqual([]);
});

it("keeps the fox safe and its stick still while the fight is paused, and goes on with both after that", () => {
  let paused = true;
  const { fight, health, defeats } = newFight();
  // The slime touches the fox, which only has to turn to the tapped one.
  const map = field([spawnAt(4, 6), enemyAt(4, 6.5)]);
  const actors = createActors(map, NO_DROP, {
    fight: { ...fight, paused: () => paused },
  });
  const slime = () => actors.enemyStates(1);
  const before = slime();

  tapEnemy(actors);
  expect(swingsIn(actors, 120)).toBe(0);
  expect(health.petals()).toBe(3);
  expect(slime()).toEqual(before);

  paused = false;
  expect(swingsIn(actors, 30)).toBe(1);
  expect(defeats).toEqual(["sulky_slime"]);
});

function bossAt(col: number, row: number, boss = "grumbling_grub", id = 9) {
  const properties = [{ name: "boss", type: "string", value: boss }];
  return { id, type: "boss", x: col * 128, y: row * 128, properties };
}

/** Lets the only boss go on to the stage, and keeps the fox's petals full. */
function runToStage(actors: Actors, { health }: ActorsFight, stage: string) {
  for (let ticks = 0; actors.bossStates(1)[0].stage !== stage; ticks++) {
    if (ticks === 60 / TICK) {
      throw new Error(`no "${stage}" in a minute`);
    }
    health.heal(health.max());
    run(actors, 1);
  }
}

/** Takes the Grub's stars, each with a swing down at it in its sulk. */
function beatGrub(actors: Actors, fight: ActorsFight) {
  while (actors.bossStars()) {
    runToStage(actors, fight, "sulk");
    const { x, z } = actors.bossStates(1)[0].position;
    actors.player.place(new Vec(x, z - 2));
    run(actors, 1, PAW);
    // Straight beside it, so that its next roll goes along the same row.
    actors.player.place(new Vec(x < 5 ? 9 : 1, z));
    // The rest of the swing.
    run(actors, 15);
  }
}

/**
 * The Grub that the fox has beaten: hungry at the right edge of the field, with
 * its feet at (9.625, 5). The others are there too.
 */
function hungryGrub(others: object[] = [], props: object[] = []) {
  const { fight } = newFight();
  const { session, items } = newSession();
  const befriended: string[] = [];
  let slept = 0;
  const map = field([spawnAt(9, 5), bossAt(5, 5), ...others], 0, props);
  const actors = createActors(map, NO_DROP, {
    fight: { ...fight, onBossBefriended: (id) => befriended.push(id) },
    items,
    onSleep() {
      slept++;
    },
  });
  beatGrub(actors, fight);
  expect(actors.bossStates(1)).toEqual([
    {
      objectId: 9,
      bossId: "grumbling_grub",
      position: { x: expect.closeTo(9.625, 9), y: 0, z: 5 },
      stage: "idle",
      hungry: true,
      friend: false,
    },
  ]);
  return { actors, session, befriended, slept: () => slept };
}

it("makes a fighting boss hungry where it stands when Peaceful mode is turned on, and one paw then befriends it", () => {
  const { fight } = newFight();
  const befriended: string[] = [];
  const actors = createActors(field([spawnAt(5, 8), bossAt(5, 4)]), NO_DROP, {
    fight: { ...fight, onBossBefriended: (id) => befriended.push(id) },
  });
  // It rolls at the fox from tick 61 on, at 5 units a second.
  run(actors, 61 + 30);
  expect(actors.bossStates(1)[0].stage).toBe("roll");

  actors.setPeaceful(true);
  run(actors, 60);

  const [grub] = actors.bossStates(1);
  expect(grub).toMatchObject({ stage: "idle", hungry: true, friend: false });
  expect(grub.position).toEqual({ x: 5, y: 0, z: expect.closeTo(6.5, 9) });
  expect(actors.bossStars()).toBeUndefined();

  actors.player.place(new Vec(5, 7.5));
  run(actors, 1, PAW);
  expect(actors.bossStates(1)[0]).toMatchObject({
    hungry: false,
    friend: true,
  });
  expect(befriended).toEqual(["grumbling_grub"]);
});

// The fox stands at (9.5, 5.9), less than a unit from the Grub, and faces down.
it.each([
  {
    next: "swings",
    others: [],
    props: [],
    acted: { swung: true, stands: false, slept: 0 },
  },
  {
    next: "lifts the pot in front",
    others: [pieceAt(11, "pot", [9, 6])],
    props: [],
    acted: { swung: false, stands: false, slept: 0 },
  },
  {
    next: "sleeps in the bed in front",
    others: [],
    props: [bedAt(9, 6)],
    acted: { swung: false, stands: false, slept: 1 },
  },
])(
  "befriends the hungry boss beside the fox on paw, and only on the next paw $next",
  ({ others, props, acted }) => {
    const { actors, befriended, slept } = hungryGrub(others, props);
    const done = () => ({
      swung: actors.player.swinging(),
      stands: actors.potStands(11),
      slept: slept(),
    });
    actors.player.place(new Vec(9.5, 5.9));

    run(actors, 1, PAW);

    expect(befriended).toEqual(["grumbling_grub"]);
    expect(actors.bossStates(1)).toMatchObject([
      { hungry: false, friend: true },
    ]);
    expect(done()).toEqual({
      swung: false,
      stands: others.length > 0,
      slept: 0,
    });

    run(actors, 1, PAW);

    expect(befriended).toHaveLength(1);
    expect(done()).toEqual(acted);
  },
);

it.each([
  {
    name: "talks to the villager",
    other: { ...owl, x: 9 * 128, y: 7 * 128 },
    talkedTo: ["mayor_owl"],
    berries: 0,
  },
  {
    name: "picks up the item",
    other: itemAt(9, 7),
    talkedTo: [],
    berries: 1,
  },
])(
  "$name in front of the fox on paw, and leaves the boss beside it hungry",
  ({ other, talkedTo, berries }) => {
    const { actors, session, befriended } = hungryGrub([other]);
    actors.player.place(new Vec(9, 6));

    expect(run(actors, 1, PAW)).toEqual(talkedTo);

    expect(session.itemCount("berry")).toBe(berries);
    expect(befriended).toEqual([]);
    expect(actors.bossStates(1)).toMatchObject([{ hungry: true }]);
  },
);

it("turns a swing on paw to a sulking Grub a little off the way the fox faces, and takes a star", () => {
  const { fight } = newFight();
  const actors = createActors(field([spawnAt(5, 6), bossAt(5, 2)]), NO_DROP, {
    fight,
  });
  runToStage(actors, fight, "sulk");
  const { x, z } = actors.bossStates(1)[0].position;
  // The middle of the Grub is 2.03 units away along (20/29, 21/29). A swing
  // straight down misses it.
  actors.player.place(new Vec(x - 1.4, z - 1 - 1.47 + 0.5));
  expect(actors.player.facing).toBe("down");

  run(actors, 1, PAW);

  expect(actors.player.swingDir().x).toBeCloseTo(20 / 29, 9);
  expect(actors.player.swingDir().y).toBeCloseTo(21 / 29, 9);
  expect(actors.bossStars()).toEqual({ left: 4, total: 5 });
});

it("swings straight ahead on paw, past a hungry boss out of reach", () => {
  const { actors } = hungryGrub();
  // The middle of the Grub is 2.03 units away, and its feet 2.4.
  actors.player.place(new Vec(9.625 - 1.4, 5 - 1 - 1.47 + 0.5));

  run(actors, 1, PAW);

  expect(actors.player.swingDir()).toEqual(new Vec(0, 1));
});

it("draws a boss between where it was in the last two ticks", () => {
  const { fight } = newFight();
  const map = field([spawnAt(5, 6), bossAt(5, 2)]);
  const actors = createActors(map, NO_DROP, { fight });

  // Noticed on tick 1, it rolls from tick 61 on, at 5 units a second.
  run(actors, 61 + 30);

  expect(actors.bossStates(1)[0].stage).toBe("roll");
  expect(actors.bossStates(1)[0].position.z).toBeCloseTo(4.5, 9);
  expect(actors.bossStates(0.5)[0].position.z).toBeCloseTo(4.5 - 2.5 / 60, 9);
});

it.each([
  { boss: "grumbling_grub", rush: "roll", throws: "spit", height: 2, count: 1 },
  { boss: "bristlecone", rush: "roll", throws: "shed", height: 3, count: 3 },
  {
    boss: "cranky_crab",
    rush: "scuttle",
    throws: "bubble_spit",
    height: 3,
    count: 1,
  },
  {
    boss: "queen_grumblebee",
    rush: "fly",
    throws: "spit",
    height: 3,
    count: 1,
  },
])(
  "tells where what the $boss throws is, and takes its own body in a $rush for none of it",
  ({ boss, rush, throws, height, count }) => {
    const { fight } = newFight();
    const map = field([spawnAt(5, 8), bossAt(5, 4, boss)]);
    const actors = createActors(map, NO_DROP, { fight });

    runToStage(actors, fight, rush);
    expect(actors.bossHazards).toEqual([]);

    runToStage(actors, fight, throws);
    // A boss that bumped into the edge of the map throws on the next tick.
    run(actors, 1);
    const { x, z } = actors.bossStates(1)[0].position;
    expect(actors.bossHazards.map(({ bossId }) => bossId)).toEqual(
      Array.from({ length: count }, () => boss),
    );
    // It has flown for two ticks at most, from the middle of the boss.
    for (const { middle } of actors.bossHazards) {
      expect(middle.sub(new Vec(x, z - height / 2)).len()).toBeLessThan(0.2);
    }
  },
);

// The fox stands at (6, 3.5) and faces down, with its companion before it.
it.each([
  {
    name: "pets the companion in front",
    acted: { hearts: 3, talkedTo: [], berries: 0, met: [], slept: 0 },
  },
  {
    name: "pets the companion in front in Peaceful mode",
    peaceful: true,
    acted: { hearts: 3, talkedTo: [], berries: 0, met: [], slept: 0 },
  },
  {
    name: "swings when the companion is behind the fox",
    at: new Vec(6, 2.75),
    acted: { swung: true },
  },
  {
    name: "swings at an enemy behind the companion",
    others: [enemyAt(6, 5)],
    acted: { swung: true },
  },
  {
    name: "swings at a sleeping enemy behind the companion",
    peaceful: true,
    others: [enemyAt(6, 5)],
    acted: { swung: true },
  },
  {
    name: "swings at a fighting boss behind the companion",
    others: [bossAt(6, 5.5)],
    acted: { swung: true },
  },
  {
    name: "talks to a villager behind the companion",
    others: [owl],
    acted: { talkedTo: ["mayor_owl"] },
  },
  {
    name: "picks up an item behind the companion",
    others: [itemAt(6, 4.75)],
    acted: { berries: 1 },
  },
  {
    name: "meets a wild critter behind the companion",
    critters: [{ id: 7, pos: new Vec(6, 4.75) }],
    acted: { met: [7] },
  },
  {
    name: "sleeps in the bed behind the companion",
    props: [bedAt(5.5, 4.5)],
    acted: { slept: 1 },
  },
])(
  "on paw $name",
  ({
    at = new Vec(6, 4.25),
    peaceful = false,
    others = [],
    critters = [],
    props = [],
    acted,
  }) => {
    const { fight } = newFight();
    const { session, items } = newSession();
    const { met, wild } = wildAt(...critters);
    let slept = 0;
    const map = field([spawnAt(6, 3.5), ...others], 0, props);
    const actors = createActors(map, NO_DROP, {
      fight: { ...fight, peaceful },
      items,
      wild,
      companion: () => ({ id: 1, pos: at }),
      onSleep() {
        slept++;
      },
    });

    const talkedTo = run(actors, 1, PAW);

    const nothing = { hearts: 0, talkedTo: [], berries: 0, met: [], slept: 0 };
    expect({
      hearts: actors.particles.filter(({ kind }) => kind === "heart").length,
      talkedTo,
      berries: session.itemCount("berry"),
      met,
      slept,
      swung: actors.player.swinging(),
    }).toEqual({ ...nothing, swung: false, ...acted });
  },
);

it("raises the hearts of a petted companion from just over its head", () => {
  const { fight } = newFight();
  const actors = createActors(field([spawnAt(6, 3.5)]), NO_DROP, {
    fight,
    companion: () => ({ id: 1, pos: new Vec(6, 4.25) }),
  });

  run(actors, 1, PAW);

  // One unit above its feet, side by side, and a tick on their way.
  expect(actors.particles.map(({ pos }) => pos)).toEqual(
    [5.625, 6, 6.375].map((x) => ({ x, y: expect.closeTo(3.25, 1) })),
  );
});
