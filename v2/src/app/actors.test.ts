import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { parseEnemies } from "../rules/combat/enemies";
import { Health } from "../rules/combat/health";
import { Regrowth } from "../rules/combat/regrowth";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import type { Rng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { GameClock } from "../rules/tick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { type Actors, type ActorsFight, createActors } from "./actors";
import { sessionItems } from "./sessionItems";

const TICK = 1 / 60;

afterEach(() => {
  vi.restoreAllMocks();
});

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
