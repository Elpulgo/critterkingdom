import { beforeEach, describe, expect, it } from "vitest";
import type { EnemyDef } from "../combat/enemies";
import { Rect, Vec } from "../geom/geom";
import { TICKS_PER_SECOND } from "../tick";
import { Grid } from "../world/collision";
import { Enemy } from "./enemy";

/** Hops 1.875 units a second after a telegraph of 0.6 s. */
const slime: EnemyDef = {
  id: "sulky_slime",
  name: { en: "Sulky Slime", sv: "Surt Slem" },
  sprite: "enemies/sulky_slime",
  behaviour: "hop_toward",
  hp: 1,
  damage: 1,
  speed: 30,
  telegraphSeconds: 0.6,
  drops: [],
  littleExplorer: undefined,
};

/** Charges 3.75 units a second after a telegraph of 0.8 s. */
const beast: EnemyDef = {
  ...slime,
  id: "thistle_beast",
  behaviour: "charge",
  hp: 2,
  speed: 60,
  telegraphSeconds: 0.8,
};

/** Rolls 2.5 units a second after a telegraph of 0.6 s. */
const pinecone: EnemyDef = {
  ...slime,
  id: "rolling_pinecone",
  behaviour: "roll",
  hp: 2,
  speed: 40,
};

/** Open ground without walls. */
const FIELD = new Rect(new Vec(0, 0), new Vec(20, 15));

/** The ground of the map that solidMiddle gives the walls of. */
const SMALL_MAP = new Rect(new Vec(0, 0), new Vec(3, 3));

/** The walls of a map of 3 by 3 cells where only the middle cell is solid. */
function solidMiddle(): Grid {
  const walls = new Grid(3, 3);
  walls.setSolid(1, 1, true);
  return walls;
}

/** The game time in seconds that the enemies read; each test moves it on. */
let now: number;
/** The ids of the enemies that reported their defeat, in order. */
let defeats: string[];

beforeEach(() => {
  now = 0;
  defeats = [];
});

function enemyAt(def: EnemyDef, x: number, y: number, walls?: Grid): Enemy {
  const enemy = new Enemy(
    def,
    new Vec(x, y),
    () => now,
    (id) => defeats.push(id),
  );
  enemy.walls = walls;
  return enemy;
}

/** A point up to the rounding of clock times. */
function near(x: number, y: number) {
  return { x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) };
}

describe("an enemy that is hit", () => {
  it.each([
    {
      name: "a thistle beast survives one hit and falls to the second",
      def: beast,
      damage: 1,
      hpAfterEachHit: [1, 0],
    },
    {
      name: "a sulky slime falls to the first hit",
      def: slime,
      damage: 1,
      hpAfterEachHit: [0],
    },
    {
      name: "a hit harder than the hit points left takes only those",
      def: beast,
      damage: 3,
      hpAfterEachHit: [0],
    },
  ])(
    "is defeated by the hit that takes its last hit point, and reports it once: $name",
    ({ def, damage, hpAfterEachHit }) => {
      const enemy = enemyAt(def, 6.25, 6.25);

      for (const hp of hpAfterEachHit) {
        expect(enemy.defeated()).toBe(false);
        expect(defeats).toEqual([]);
        expect(enemy.hit(damage)).toBe(true);
        expect(enemy.hp).toBe(hp);
      }

      expect(enemy.defeated()).toBe(true);
      expect(enemy.hit(damage)).toBe(false);
      expect(defeats).toEqual([def.id]);
    },
  );

  it("takes hits only while it is dizzy when it is a rolling pinecone", () => {
    const enemy = enemyAt(pinecone, 6.25, 6.25);
    const critter = new Vec(8.75, 6.25);
    // It has not even noticed the critter yet.
    expect(enemy.hit(1)).toBe(false);

    // A wind-up of 0.6 s and 4 units at 2.5 a second: 2.2 s, or 132 ticks. The
    // last of them still rolls.
    for (let tick = 0; tick <= 132; tick++) {
      now = tick / TICKS_PER_SECOND;
      enemy.update(critter, FIELD);
      expect(enemy.hit(1), `in its ${enemy.phase()} at tick ${tick}`).toBe(
        false,
      );
    }
    now = 133 / TICKS_PER_SECOND;
    enemy.update(critter, FIELD);
    expect(enemy.phase()).toBe("recover");
    expect(enemy.hp).toBe(2);

    expect(enemy.hit(1)).toBe(true);
    expect(enemy.hp).toBe(1);
    expect(enemy.hit(1)).toBe(true);
    expect(enemy.defeated()).toBe(true);
    expect(defeats).toEqual(["rolling_pinecone"]);
  });

  it.each([
    { name: "on the tick of the hit", def: beast, after: 0, flash: 1 },
    { name: "just before 0.1 s is over", def: beast, after: 0.099, flash: 1 },
    { name: "after 0.1 s", def: beast, after: 0.1, flash: 0 },
    { name: "long after the hit", def: beast, after: 1, flash: 0 },
    { name: "on the defeating hit", def: slime, after: 0, flash: 1 },
    { name: "0.1 s after its defeat", def: slime, after: 0.1, flash: 0 },
  ])(
    "is white for a tenth of a second: $name it is $flash",
    ({ def, after, flash }) => {
      now = 2;
      const enemy = enemyAt(def, 6.25, 6.25);
      enemy.hit(1);

      now = 2 + after;

      expect(enemy.flash()).toBe(flash);
    },
  );

  it("does not turn white without a hit that takes hit points", () => {
    const unhurt = enemyAt(beast, 6.25, 6.25);
    expect(unhurt.flash()).toBe(0);
    expect(unhurt.hit(0)).toBe(false);
    expect(unhurt.flash()).toBe(0);
    expect(unhurt.hp).toBe(2);

    const rolling = enemyAt(pinecone, 6.25, 6.25);
    rolling.hit(1);
    expect(rolling.flash()).toBe(0);

    const defeated = enemyAt(slime, 6.25, 6.25);
    defeated.hit(1);
    now = 0.5;
    expect(defeated.hit(1)).toBe(false);
    expect(defeated.flash()).toBe(0);
  });
});

describe("an enemy that sleeps", () => {
  it("can be hit, also when it is a pinecone that fell asleep in its roll", () => {
    const enemy = enemyAt(pinecone, 6.25, 6.25);
    for (const at of [0, 0.6, 0.7]) {
      now = at;
      enemy.update(new Vec(8.75, 6.25), FIELD);
    }
    expect(enemy.phase()).toBe("attack");
    expect(enemy.hit(1)).toBe(false);

    enemy.sleep();

    expect(enemy.hit(1)).toBe(true);
    expect(enemy.hp).toBe(1);
  });

  it("does not finish its hop when it wakes, but winds up anew", () => {
    const enemy = enemyAt(slime, 6.25, 6.25);
    const critter = new Vec(4.375, 6.25);
    for (const at of [0, 0.6, 0.7]) {
      now = at;
      enemy.update(critter, FIELD);
    }
    expect(enemy.hazards()).toHaveLength(1);

    enemy.sleep();
    expect(enemy.hazards()).toEqual([]);
    enemy.wake();
    now = 0.8;
    enemy.update(critter, FIELD);

    expect(enemy.phase()).toBe("telegraph");
    expect(enemy.hazards()).toEqual([]);
    expect(enemy.pos).toEqual(near(6.0625, 6.25));
  });
});

describe("a defeated enemy", () => {
  it("stops hurting, runs away from the critter for one second and is gone", () => {
    const enemy = enemyAt(slime, 6.25, 6.25);
    const critter = new Vec(4.375, 6.25);
    for (const at of [0, 0.6, 0.7]) {
      now = at;
      enemy.update(critter, FIELD);
    }
    // It is in the middle of its hop to the left.
    expect(enemy.phase()).toBe("attack");
    expect(enemy.hazards()).toHaveLength(1);
    expect(enemy.pos).toEqual(near(6.0625, 6.25));

    enemy.hit(1);
    expect(enemy.hazards()).toEqual([]);
    expect(enemy.phase()).toBe("idle");
    expect(enemy.gone()).toBe(false);

    for (const { at, x, gone } of [
      { at: 1.2, x: 7.9375, gone: false },
      { at: 1.699, x: 9.80875, gone: false },
      { at: 1.7, x: 9.8125, gone: true },
      { at: 2.5, x: 9.8125, gone: true },
    ]) {
      now = at;
      enemy.update(critter, FIELD);
      expect(enemy.hazards(), `at ${at} s`).toEqual([]);
      expect(enemy.pos, `at ${at} s`).toEqual(near(x, 6.25));
      expect(enemy.gone(), `at ${at} s`).toBe(gone);
    }
  });

  it("runs no further than one second's way when its next step comes late", () => {
    const enemy = enemyAt(slime, 6.25, 6.25);
    enemy.hit(1);

    now = 5;
    enemy.update(new Vec(4.375, 6.25), FIELD);

    expect(enemy.pos).toEqual(near(10, 6.25));
  });

  it("runs to the right when the critter stands exactly on it", () => {
    const enemy = enemyAt(slime, 6.25, 6.25);
    enemy.hit(1);

    now = 0.4;
    enemy.update(new Vec(6.25, 6.25), FIELD);

    expect(enemy.pos).toEqual(near(7.75, 6.25));
  });

  it("slides along a wall in its way, and does not take up the charge it was in", () => {
    const enemy = enemyAt(beast, 0.5, 1.3, solidMiddle());
    // Up and to the left, so that the beast runs off down and to the right.
    const critter = new Vec(0.2, 0.9);
    for (const at of [0, 0.8]) {
      now = at;
      enemy.update(critter, SMALL_MAP);
    }
    expect(enemy.phase()).toBe("attack");
    enemy.hit(2);

    // It wants to run 0.9 to the right and 1.2 down.
    now = 1.2;
    enemy.update(critter, SMALL_MAP);

    expect(enemy.pos).toEqual(near(0.625, 2.5));
    expect(enemy.phase()).toBe("idle");
    expect(enemy.hazards()).toEqual([]);
  });
});

describe("an attacking enemy among walls", () => {
  it("slides along the wall while it hops, and the hop goes on", () => {
    const enemy = enemyAt(slime, 0.5, 1.3, solidMiddle());
    // Two units away, down and to the right.
    const critter = new Vec(1.7, 2.9);
    enemy.update(critter, SMALL_MAP);

    // The hop wants to go 0.45 to the right and 0.6 down in its first 0.4 s.
    now = 1;
    enemy.update(critter, SMALL_MAP);

    expect(enemy.pos).toEqual(near(0.625, 1.9));
    expect(enemy.phase()).toBe("attack");
    expect(enemy.hazards()).toHaveLength(1);
  });

  it("ends a charge at the wall that stops it and rests there", () => {
    const enemy = enemyAt(beast, 0.5, 1.75, solidMiddle());
    // On the other side of the solid cell.
    const critter = new Vec(2.5, 1.75);

    // It shakes until 0.8 s and the wall stops it in the step to 0.9 s, long
    // before the 2 s at which a whole charge would end.
    for (let tenths = 0; tenths <= 18; tenths++) {
      now = tenths / 10;
      enemy.update(critter, SMALL_MAP);
      expect(enemy.pos.x, `at ${now} s`).toBeLessThanOrEqual(0.625);
      if (tenths >= 9) {
        expect(enemy.phase(), `at ${now} s`).toBe("recover");
        expect(enemy.hazards(), `at ${now} s`).toEqual([]);
      }
    }
    expect(enemy.pos).toEqual(near(0.625, 1.75));
  });

  it("ends a charge at the edge of the area and rests there", () => {
    const enemy = enemyAt(beast, 19.25, 6.25);
    const critter = new Vec(20, 6.25);

    // The charge wants to go 1.125 in its first 0.3 s.
    for (const at of [0, 0.8, 1.1]) {
      now = at;
      enemy.update(critter, FIELD);
    }

    expect(enemy.pos).toEqual(near(20, 6.25));
    expect(enemy.phase()).toBe("recover");
    expect(enemy.hazards()).toEqual([]);
  });

  it("charges its whole 4.5 units on open ground beside walls", () => {
    const enemy = enemyAt(beast, 6.25, 6.25, solidMiddle());
    const critter = new Vec(9.375, 6.25);

    // It shakes until tick 48 and charges until tick 120.
    for (let tick = 0; tick <= 120; tick++) {
      now = tick / TICKS_PER_SECOND;
      enemy.update(critter, FIELD);
      if (tick >= 48) {
        expect(enemy.phase(), `at tick ${tick}`).toBe("attack");
      }
    }

    expect(enemy.pos).toEqual(near(10.75, 6.25));
  });
});
