import { beforeEach, describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { Grid } from "../world/collision";
import { type Boss, BOSS_KINDS, type BossState, spawnBoss } from "./boss";

/** Open ground without walls. */
const FIELD = new Rect(new Vec(0, 0), new Vec(40, 30));
/** Where a boss stands in FIELD. */
const START = new Vec(18.75, 12.5);
/** A critter 3.75 units to the right of START, where every boss notices it. */
const NEAR = new Vec(22.5, 12.5);
/** A critter that no boss at START notices. */
const FAR = new Vec(37.5, 12.5);

/**
 * Each boss on open ground, noticing the critter at 0 s: a time in each stage of
 * its first round that it cannot be hit in, and one in the stage that it can.
 */
const BOSSES = [
  {
    id: "grumbling_grub",
    safe: [
      { at: 0.5, stage: "roll_wind_up" },
      { at: 1.5, stage: "roll" },
      { at: 3, stage: "spit_wind_up" },
      { at: 5, stage: "spit" },
    ],
    vulnerable: { at: 8, stage: "sulk" },
  },
  {
    id: "bristlecone",
    safe: [
      { at: 0.5, stage: "roll_wind_up" },
      { at: 1.5, stage: "roll" },
      { at: 3, stage: "shed" },
    ],
    vulnerable: { at: 4, stage: "dizzy" },
  },
  {
    id: "cranky_crab",
    safe: [
      { at: 0.5, stage: "scuttle_wind_up" },
      { at: 1.5, stage: "scuttle" },
      { at: 3, stage: "bubble_wind_up" },
      { at: 4, stage: "bubble_spit" },
    ],
    vulnerable: { at: 8, stage: "tired" },
  },
  {
    id: "queen_grumblebee",
    safe: [
      { at: 0.5, stage: "fly_wind_up" },
      { at: 1.5, stage: "fly" },
      { at: 3, stage: "spit_wind_up" },
      { at: 5, stage: "spit" },
    ],
    vulnerable: { at: 8, stage: "rest" },
  },
];

/** The game time in tenths of a second, so that it adds up without rounding. */
let tenths: number;

beforeEach(() => {
  tenths = 0;
});

function bossAt(
  id: string,
  pos: Vec,
  state: BossState = "fighting",
  walls?: Grid,
): Boss {
  const boss = spawnBoss(id, state, pos, () => tenths / 10, "explorer");
  if (!boss) {
    throw new Error(`no boss "${id}"`);
  }
  boss.walls = walls;
  return boss;
}

/** Updates boss every tenth of a second, from now up to and with to seconds. */
function runTo(boss: Boss, to: number, critter = NEAR, area = FIELD): void {
  boss.update(critter, area);
  while (tenths < Math.round(to * 10)) {
    tenths++;
    boss.update(critter, area);
  }
}

/** Updates boss every tenth of a second until it is in stage, 15 s at the most. */
function runToStage(boss: Boss, stage: string): void {
  for (const limit = tenths + 150; tenths < limit;) {
    tenths++;
    boss.update(NEAR, FIELD);
    if (boss.stage() === stage) {
      return;
    }
  }
  throw new Error(`never came to ${stage}, but is in ${boss.stage()}`);
}

/** Expects 20 s beside the critter in which boss stays, hurts nothing and takes no hit. */
function expectHarmless(boss: Boss): void {
  const { pos } = boss;
  for (const end = tenths + 200; tenths < end;) {
    tenths++;
    boss.update(NEAR, FIELD);
    expect(boss.pos).toEqual(pos);
    expect(boss.hazards()).toEqual([]);
    expect(boss.stage()).toBe("idle");
    expect(boss.hit(2)).toBe(false);
    expect(boss.stars()).toBe(0);
  }
}

/** Walls in a grid of open cells: every cell of the column col. */
function wallAt(col: number, cols: number, rows: number): Grid {
  const walls = new Grid(cols, rows);
  for (let row = 0; row < rows; row++) {
    walls.setSolid(col, row, true);
  }
  return walls;
}

describe("the stars of a boss", () => {
  it.each(BOSSES)(
    "are safe in every stage of $id but one",
    ({ id, safe, vulnerable }) => {
      const unaware = bossAt(id, START);
      unaware.update(FAR, FIELD);
      expect(unaware.stage()).toBe("idle");
      expect(unaware.hit(1)).toBe(false);
      expect(unaware.stars()).toBe(5);

      const boss = bossAt(id, START);
      for (const { at, stage } of safe) {
        runTo(boss, at);
        expect(boss.stage()).toBe(stage);
        expect(boss.hit(1), `in its ${stage}`).toBe(false);
        expect(boss.stars()).toBe(5);
      }
      runTo(boss, vulnerable.at);
      expect(boss.stage()).toBe(vulnerable.stage);
      expect(BOSS_KINDS.get(id)?.vulnerableStage).toBe(vulnerable.stage);
      expect(boss.hit(1)).toBe(true);
    },
  );

  it.each(
    BOSSES.flatMap(({ id, vulnerable }) => [
      { id, vulnerable, damage: 1, lands: true, left: 4 },
      { id, vulnerable, damage: 2, lands: true, left: 4 },
      { id, vulnerable, damage: 0, lands: false, left: 5 },
    ]),
  )(
    "go one at a time: a hit of $damage leaves $id $left",
    ({ id, vulnerable, damage, lands, left }) => {
      const boss = bossAt(id, START);
      runTo(boss, vulnerable.at);

      expect(boss.hit(damage)).toBe(lands);

      expect(boss.stars()).toBe(left);
    },
  );

  it.each(BOSSES)(
    "are safe again after a hit, which makes $id wind up its next move",
    ({ id, safe, vulnerable }) => {
      const boss = bossAt(id, START);
      runToStage(boss, vulnerable.stage);
      expect(boss.hit(1)).toBe(true);

      expect(boss.hit(1)).toBe(false);
      boss.update(NEAR, FIELD);
      expect(boss.stage()).toBe(safe[0].stage);
      expect(boss.hit(1)).toBe(false);
      expect(boss.stars()).toBe(4);
    },
  );

  it.each(BOSSES)(
    "are gone after five rounds, which leaves $id hungry and harmless",
    ({ id, vulnerable }) => {
      const boss = bossAt(id, START);
      for (const left of [4, 3, 2, 1, 0]) {
        runToStage(boss, vulnerable.stage);
        expect(boss.hungry()).toBe(false);
        expect(boss.hit(1)).toBe(true);
        expect(boss.stars()).toBe(left);
      }

      expect(boss.hungry()).toBe(true);
      expect(boss.friend()).toBe(false);
      expectHarmless(boss);
      expect(boss.hungry()).toBe(true);
    },
  );
});

describe("feeding a boss", () => {
  it.each(BOSSES)(
    "makes $id a harmless friend, only when it is hungry and only once",
    ({ id }) => {
      const fighting = bossAt(id, START);
      expect(fighting.feed()).toBe(false);
      expect(fighting.friend()).toBe(false);

      const boss = bossAt(id, START, "hungry");
      expect(boss.hungry()).toBe(true);
      expectHarmless(boss);

      expect(boss.feed()).toBe(true);
      expect(boss.friend()).toBe(true);
      expect(boss.hungry()).toBe(false);
      expect(boss.feed()).toBe(false);
      expectHarmless(boss);
    },
  );

  it.each(BOSSES)(
    "does nothing to $id when it starts as a friend",
    ({ id }) => {
      const boss = bossAt(id, START, "friend");

      expect(boss.feed()).toBe(false);
      expect(boss.friend()).toBe(true);
      expect(boss.hungry()).toBe(false);
      expectHarmless(boss);
    },
  );
});

describe("a boss that meets a wall", () => {
  /** The ground of a map of 10 by 4 cells whose column 6 is solid. */
  const area = new Rect(new Vec(0, 0), new Vec(10, 4));

  // The feet box stops with its right edge at 6. The last step that moves would
  // go further than that, so the script goes on to its next stage there.
  it.each([
    {
      id: "grumbling_grub",
      from: 3,
      steps: [
        { at: 1.4, stage: "roll", x: 5, hazards: 1 },
        { at: 1.5, stage: "spit_wind_up", x: 5.25, hazards: 0 },
        { at: 2.4, stage: "spit_wind_up", x: 5.25, hazards: 0 },
        { at: 2.5, stage: "spit", x: 5.25, hazards: 1 },
      ],
    },
    {
      id: "bristlecone",
      from: 3,
      steps: [
        { at: 1.3, stage: "roll", x: 4.5, hazards: 1 },
        { at: 1.4, stage: "shed", x: 4.875, hazards: 0 },
        { at: 2.3, stage: "shed", x: 4.875, hazards: 3 },
        { at: 2.4, stage: "dizzy", x: 4.875, hazards: 0 },
      ],
    },
    {
      id: "cranky_crab",
      from: 3,
      steps: [
        { at: 1.3, stage: "scuttle", x: 4.5, hazards: 1 },
        { at: 1.4, stage: "bubble_wind_up", x: 4.75, hazards: 0 },
        { at: 2.3, stage: "bubble_wind_up", x: 4.75, hazards: 0 },
        { at: 2.4, stage: "bubble_spit", x: 4.75, hazards: 1 },
      ],
    },
    {
      id: "queen_grumblebee",
      from: 2.75,
      steps: [
        { at: 1.4, stage: "fly", x: 4.5, hazards: 1 },
        { at: 1.5, stage: "spit_wind_up", x: 4.75, hazards: 0 },
        { at: 2.4, stage: "spit_wind_up", x: 4.75, hazards: 0 },
        { at: 2.5, stage: "spit", x: 4.75, hazards: 1 },
      ],
    },
  ])("stops there and goes on with its script: $id", ({ id, from, steps }) => {
    const boss = bossAt(id, new Vec(from, 3), "fighting", wallAt(6, 10, 4));

    for (const { at, stage, x, hazards } of steps) {
      runTo(boss, at, new Vec(8.125, 3), area);
      expect(boss.stage(), `at ${at} s`).toBe(stage);
      expect(boss.pos.x, `at ${at} s`).toBeCloseTo(x, 9);
      expect(boss.hazards(), `at ${at} s`).toHaveLength(hazards);
    }
  });

  it.each([
    { id: "grumbling_grub", next: "spit_wind_up" },
    { id: "bristlecone", next: "shed" },
    { id: "cranky_crab", next: "bubble_wind_up" },
    { id: "queen_grumblebee", next: "spit_wind_up" },
  ])("stops the same way at the edge of the area: $id", ({ id, next }) => {
    // The edge is 1.9 units away, which each boss would pass by 1.5 s.
    const boss = bossAt(id, new Vec(8.1, 3));

    for (const at of [1, 1.1, 1.2, 1.3, 1.4, 1.5]) {
      runTo(boss, at, new Vec(10, 3), area);
      expect(area.contains(boss.pos), `at ${at} s`).toBe(true);
    }

    expect(boss.pos.x).toBe(10);
    expect(boss.stage()).toBe(next);
  });
});

describe("a roll that starts beside a wall", () => {
  /** The ground of a map of 10 by 20 cells whose column 6 is solid. */
  const area = new Rect(new Vec(0, 0), new Vec(10, 20));
  const walls = wallAt(6, 10, 20);

  // Each boss touches the wall on its right from the start. A whole roll is 7.5
  // units long, from 1 s to 2.5 s.
  it.each([
    {
      name: "the Bristlecone slides along it when it rolls mostly along it",
      id: "bristlecone",
      from: new Vec(4.875, 5.3125),
      way: new Vec(3, 4),
      at: 2.5,
      stage: "roll",
      y: 11.3125,
    },
    {
      name: "the Bristlecone bumps when it rolls mostly into it",
      id: "bristlecone",
      from: new Vec(4.875, 5.3125),
      way: new Vec(4, 3),
      at: 1.1,
      stage: "shed",
      y: 5.6125,
    },
    {
      name: "the Bristlecone bumps in a corner, whichever way it rolls",
      id: "bristlecone",
      from: new Vec(4.875, 20),
      way: new Vec(3, 4),
      at: 1.1,
      stage: "shed",
      y: 20,
    },
    {
      name: "the Grub stops at once, also when it rolls mostly along it",
      id: "grumbling_grub",
      from: new Vec(5.25, 5.3125),
      way: new Vec(3, 4),
      at: 1.1,
      stage: "spit_wind_up",
      y: 5.7125,
    },
  ])("$name", ({ id, from, way, at, stage, y }) => {
    const boss = bossAt(id, from, "fighting", walls);

    runTo(boss, at, from.add(way), area);

    expect(boss.stage()).toBe(stage);
    expect(boss.pos.x).toBeCloseTo(from.x, 9);
    expect(boss.pos.y).toBeCloseTo(y, 9);
  });
});

describe("the Crab in its room", () => {
  it("never gets out through a gap in the walls on another row", () => {
    // Walls all around, open to the left and the right on row 2 only.
    const walls = new Grid(10, 5);
    walls.setBlocked(new Rect(new Vec(0, 0), new Vec(1, 5)), true);
    walls.setBlocked(new Rect(new Vec(9, 0), new Vec(10, 5)), true);
    walls.setBlocked(new Rect(new Vec(0, 4), new Vec(10, 5)), true);
    walls.setBlocked(new Rect(new Vec(0, 2), new Vec(10, 3)), false);
    const crab = bossAt("cranky_crab", new Vec(5, 1.5), "fighting", walls);
    // Beyond the gap on the right.
    const critter = new Vec(9.5, 2.5);

    for (let at = 0; at <= 40; at++) {
      runTo(crab, at, critter, new Rect(new Vec(0, 0), new Vec(10, 5)));
      expect(crab.pos.y, `at ${at} s`).toBe(1.5);
      expect(crab.pos.x, `at ${at} s`).toBeLessThanOrEqual(7.75);
    }
    // It did scuttle toward the critter, up to the wall.
    expect(crab.pos.x).toBeCloseTo(7.75, 9);
  });
});

describe("spawning a boss", () => {
  it("gives nothing for an id that no boss has", () => {
    expect(
      spawnBoss("pebble_golem", "fighting", START, () => 0, "explorer"),
    ).toBeUndefined();
  });
});
