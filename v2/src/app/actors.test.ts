import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { afterEach, expect, it, vi } from "vitest";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import type { Rng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { type Actors, createActors } from "./actors";
import { createDayNight } from "./dayNight";
import { sessionItems } from "./sessionItems";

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
 * A new session that knows berries and planks, and the quest "pie" for one of
 * each, in that order. It keeps the items of the field.
 */
function newSession() {
  const item = (id: string) => ({ id, name: { en: id, sv: id }, icon: id });
  const collect = (id: string) => ({ type: "collect", item: id, count: 1 });
  const session = createSession(
    [parseQuest({ id: "pie", steps: [collect("berry"), collect("plank")] })],
    parseCatalog([item("berry"), item("plank")]),
  );
  return { session, items: sessionItems(session, "field") };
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
function puzzleRoom(start: Vec) {
  const catalog = parseCatalog(shipped("data/items.json"));
  const session = createSession([], catalog);
  const actors = createActors(parseMap(shipped("maps/puzzle_test.tmj")), rng, {
    start,
    items: sessionItems(session, "puzzle_test"),
    potDrops: [{ item: "berry", chance: 1 }],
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
