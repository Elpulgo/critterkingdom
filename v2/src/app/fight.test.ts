import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type EnemyDef, parseEnemies } from "../rules/combat/enemies";
import { Health } from "../rules/combat/health";
import { Regrowth } from "../rules/combat/regrowth";
import { Player } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import { seededRng } from "../rules/random";
import { GameClock } from "../rules/tick";
import { parseMap } from "../rules/world/tilemap";
import { standingWalls, walkableArea } from "../rules/world/walls";
import { createFight, type FightOptions } from "./fight";

const TICK = 1 / 60;
const STILL = new Vec(0, 0);
const DOWN = new Vec(0, 1);
const UP = new Vec(0, -1);

function shipped(name: string): unknown {
  const assets = new URL("../../../assets/", import.meta.url);
  return JSON.parse(readFileSync(new URL(name, assets), "utf8"));
}

/**
 * An open room of 16 by 12 cells with a wall around it, a slime at (3, 3), a
 * mushroom at (8, 4.5) and, for explorers only, a thistle beast at (13, 3).
 */
const testroom = parseMap(shipped("maps/testroom.tmj"));
const glowCave = parseMap(shipped("maps/glow_cave.tmj"));
const definitions = parseEnemies(shipped("data/enemies.json"));

/**
 * The fight of the test room, or of another map, that the critter enters with
 * its feet at (x, y).
 */
function startFight(
  x: number,
  y: number,
  options: Partial<
    Pick<FightOptions, "definitions" | "preset" | "weapon" | "clock" | "health">
  > = {},
  map = testroom,
) {
  const entrance = new Vec(x, y);
  const player = new Player(entrance);
  const walls = standingWalls(map);
  player.walls = walls;
  const clock = options.clock ?? new GameClock();
  const health = options.health ?? new Health(clock.now);
  const defeats: string[] = [];
  const wakes: Vec[] = [];
  const fight = createFight(map, {
    player,
    walls,
    health,
    regrowth: new Regrowth(health),
    entrance,
    definitions,
    preset: "explorer",
    clock,
    // Its first two draws, 0.01 and 0.06, drop a heart and a berry.
    rng: seededRng(7),
    weapon: () => "stick",
    onDefeat: (enemyId) => defeats.push(enemyId),
    onWake: (wakePoint) => {
      wakes.push(wakePoint);
      player.place(wakePoint);
    },
    ...options,
  });

  /** Runs ticks in which the critter stands still or goes on with its swing. */
  function run(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      if (!fight.holding) {
        player.update(TICK, STILL, walkableArea(map));
      }
      fight.update(TICK);
    }
  }

  /** Swings down and runs the 15 ticks of the swing and the 3 of a hold. */
  function swingDown() {
    fight.startSwing(DOWN);
    run(15 + 3);
  }

  function enemy(id: string) {
    const found = fight.enemies.find(({ def }) => def.id === id);
    if (!found) {
      throw new Error(`no ${id} in the fight`);
    }
    return found;
  }

  return {
    fight,
    player,
    health,
    clock,
    defeats,
    wakes,
    run,
    swingDown,
    enemy,
  };
}

/** The definitions of enemies.json with one of them changed. */
function withChanged(id: string, change: Partial<EnemyDef>): EnemyDef[] {
  return definitions.map((def) =>
    def.id === id ? { ...def, ...change } : def,
  );
}

describe("the enemies of a map", () => {
  it.each([
    {
      preset: "explorer" as const,
      expected: [
        { id: "sulky_slime", at: { x: 3, y: 3 }, hp: 1, speed: 30 },
        { id: "thistle_beast", at: { x: 13, y: 3 }, hp: 2, speed: 60 },
        { id: "grumpy_mushroom", at: { x: 8, y: 4.5 }, hp: 1, speed: 25 },
      ],
    },
    {
      preset: "little-explorer" as const,
      expected: [
        { id: "sulky_slime", at: { x: 3, y: 3 }, hp: 1, speed: 20 },
        { id: "grumpy_mushroom", at: { x: 8, y: 4.5 }, hp: 1, speed: 15 },
      ],
    },
  ])(
    "stand at their markers with the stats of the preset, without the explorer-only ones on Little Explorer: $preset",
    ({ preset, expected }) => {
      const { fight } = startFight(8, 10.5, { preset });

      expect(
        fight.enemies.map(({ def, pos, hp }) => ({
          id: def.id,
          at: pos,
          hp,
          speed: def.speed,
        })),
      ).toEqual(expected);
    },
  );

  it("cannot be built when a marker names an enemy without a definition", () => {
    const slimeOnly = definitions.filter(({ id }) => id === "sulky_slime");

    expect(() => startFight(8, 10.5, { definitions: slimeOnly })).toThrow(
      /object 3\b.*"thistle_beast"/,
    );
  });
});

describe("a hazard that touches the critter", () => {
  // The critter stands so close to the slime that their hurt-boxes touch.
  it.each([
    { damage: 1, petalsLeft: 2 },
    { damage: 2, petalsLeft: 1 },
  ])(
    "takes the enemy's damage of $damage once, and nothing before the slime's wind-up is over",
    ({ damage, petalsLeft }) => {
      const { health, run } = startFight(2.4375, 3, {
        definitions: withChanged("sulky_slime", { damage }),
      });

      // Noticed on tick 1, the critter is safe until the 0.6 s end on tick 37.
      run(36);
      expect(health.petals()).toBe(3);

      // The hop is over by tick 67, and the next one begins after tick 100.
      run(64);
      expect(health.petals()).toBe(petalsLeft);
    },
  );

  it("takes nothing from a critter that the hop does not reach", () => {
    const { health, run, enemy } = startFight(3, 5.9);

    run(100);

    // The slime noticed the critter and hopped 0.9375 units towards it.
    expect(enemy("sulky_slime").pos).toEqual({
      x: 3,
      y: expect.closeTo(3.9375, 9),
    });
    expect(health.petals()).toBe(3);
  });

  it("pops on the critter without holding the fight", () => {
    const { fight, health, clock, run } = startFight(2.4375, 3);

    for (let tick = 1; tick <= 100 && health.petals() === 3; tick++) {
      run(1);
    }

    expect(health.petals()).toBe(2);
    // The middle of the critter's body is half a unit above its feet.
    expect(fight.effects.particles()).toEqual(
      Array.from({ length: 6 }, () => ({
        kind: "dot",
        pos: { x: 2.4375, y: 2.5 },
        alpha: 1,
      })),
    );
    const hurtAt = clock.now();
    run(3);
    expect(clock.now()).toBeCloseTo(hurtAt + 0.05, 9);
  });
});

describe("a swing", () => {
  // From (3, 2) a swing down reaches from (2.3125, 1.25) to (3.6875, 2.625).
  it("hits every enemy in reach once, also when paw is pressed again during it", () => {
    const { fight, enemy, run } = startFight(3, 2);
    const [slime, beast] = [enemy("sulky_slime"), enemy("thistle_beast")];
    beast.pos = new Vec(3.625, 2.75);

    fight.startSwing(DOWN);
    run(9);
    expect(fight.startSwing(DOWN)).toBe(false);
    run(9);

    expect(slime.defeated()).toBe(true);
    expect(beast.hp).toBe(1);
  });

  it.each([
    { weapon: "sturdy_stick", swings: 1 },
    { weapon: "stick", swings: 2 },
  ])(
    "takes the damage of the weapon in use: $swings with the $weapon for a thistle beast",
    ({ weapon, swings }) => {
      const { enemy, swingDown } = startFight(3, 2, { weapon: () => weapon });
      const beast = enemy("thistle_beast");
      beast.pos = new Vec(3.625, 2.75);

      for (let swing = 1; swing <= swings; swing++) {
        expect(beast.defeated()).toBe(false);
        swingDown();
      }

      expect(beast.defeated()).toBe(true);
    },
  );

  it.each([
    { name: "hits on its last tick", ticksBefore: 14, hp: 1 },
    { name: "is over one tick later", ticksBefore: 15, hp: 2 },
  ])("lasts 15 ticks for what comes into reach: it $name", (row) => {
    // The slime is out of reach, so nothing holds the fight.
    const { fight, enemy, run } = startFight(8, 9);
    const beast = enemy("thistle_beast");
    fight.startSwing(DOWN);
    run(row.ticksBefore);

    beast.pos = new Vec(8, 10);
    run(3);

    expect(beast.hp).toBe(row.hp);
  });

  it("that lands holds the enemies for three ticks while the pop keeps ageing", () => {
    const { fight, clock, enemy, run } = startFight(3, 2);
    const slime = enemy("sulky_slime");
    fight.startSwing(DOWN);
    run(1);
    expect(slime.defeated()).toBe(true);
    const landedAt = clock.now();

    // A pop lives 0.2 s, which is 12 ticks.
    for (const alpha of [11 / 12, 10 / 12, 9 / 12]) {
      run(1);
      expect(slime.pos).toEqual({ x: 3, y: 3 });
      expect(clock.now()).toBe(landedAt);
      expect(fight.effects.particles()[0].alpha).toBeCloseTo(alpha, 9);
    }

    // It runs off at 3.75 units a second, and does not catch up on the hold.
    run(1);
    expect(slime.pos).toEqual({ x: 3, y: expect.closeTo(3.0625, 9) });
  });

  it.each([
    { name: "no enemy is in reach", y: 9 },
    { name: "the pinecone in reach is not dizzy", y: 2 },
  ])("neither pops nor holds the fight when $name", ({ y }) => {
    const { fight, clock, run } = startFight(3, y, {
      // The room has no pinecone, so its slime behaves like one.
      definitions: withChanged("sulky_slime", { behaviour: "roll" }),
    });

    fight.startSwing(DOWN);
    run(6);

    expect(fight.effects.particles()).toEqual([]);
    expect(clock.now()).toBeCloseTo(0.1, 9);
  });
});

describe("a defeated enemy", () => {
  it("reports its id once, poofs, leaves its drops at its feet and is gone after its run-off", () => {
    const { fight, defeats, enemy, run } = startFight(3, 2);
    const slime = enemy("sulky_slime");

    fight.startSwing(DOWN);
    run(1);

    const drops = [
      { itemId: "heart", pos: { x: 3, y: 3 } },
      { itemId: "berry", pos: { x: 3, y: 3 } },
    ];
    expect(defeats).toEqual(["sulky_slime"]);
    expect(fight.drops).toEqual(drops);
    const particles = fight.effects.particles();
    expect(particles.map(({ kind }) => kind)).toEqual([
      ...Array.from({ length: 6 }, () => "dot"),
      ...Array.from({ length: 4 }, () => ["flower", "heart"]).flat(),
    ]);
    for (const { pos } of particles) {
      expect(pos).toEqual({ x: 3, y: expect.closeTo(2.5, 9) });
    }

    // Three ticks of hold and all but the last tick of the second's run-off.
    run(3 + 59);
    expect(fight.enemies).toContain(slime);
    run(1);
    expect(fight.enemies.map(({ def }) => def.id)).toEqual([
      "thistle_beast",
      "grumpy_mushroom",
    ]);
    expect(defeats).toEqual(["sulky_slime"]);
    expect(fight.drops).toEqual(drops);
  });

  it("does not run off through a wall", () => {
    const { fight, enemy, run } = startFight(3, 3);
    const slime = enemy("sulky_slime");
    slime.pos = new Vec(3, 2);

    fight.startSwing(UP);
    run(1 + 3 + 59);

    // Its feet box, 0.625 deep, is flush against the wall that ends at y = 1.
    expect(slime.defeated()).toBe(true);
    expect(slime.pos).toEqual({ x: 3, y: expect.closeTo(1.625, 6) });
  });
});

describe("the Sparkle Wand", () => {
  // From (3, 8) the slime at (3, 3) is far beyond the stick, and does not notice
  // the critter. A sparkle shot up starts at (3, 7.5).
  it.each([
    { weapon: "sparkle_wand", defeats: ["sulky_slime"] },
    { weapon: "sturdy_stick", defeats: [] },
  ])(
    "defeats an enemy that a stick cannot reach: $weapon",
    ({ weapon, defeats: expected }) => {
      const { fight, defeats, run } = startFight(3, 8, {
        weapon: () => weapon,
      });

      fight.startSwing(UP);
      run(64);

      expect(defeats).toEqual(expected);
      expect(fight.shots).toEqual([]);
    },
  );

  it("takes its damage off only the first enemy on the line of its sparkle", () => {
    const { fight, enemy, run } = startFight(3, 8, {
      weapon: () => "sparkle_wand",
      definitions: withChanged("sulky_slime", { hp: 3 }),
    });
    const [slime, beast] = [enemy("sulky_slime"), enemy("thistle_beast")];
    beast.pos = new Vec(3, 1.9);

    fight.startSwing(UP);
    run(47);
    // One pop, on the slime, and none where the sparkle ended.
    expect(fight.effects.particles()).toEqual(
      Array.from({ length: 6 }, () => ({
        kind: "dot",
        pos: { x: 3, y: 2.5 },
        alpha: 1,
      })),
    );
    run(30);

    expect(slime.hp).toBe(1);
    expect(beast.hp).toBe(2);
  });

  it("shoots past an enemy that is defeated already", () => {
    const { fight, enemy, run } = startFight(3, 8, {
      weapon: () => "sparkle_wand",
    });
    const [slime, beast] = [enemy("sulky_slime"), enemy("thistle_beast")];
    fight.startSwing(UP);
    run(47 + 3);
    expect(slime.defeated()).toBe(true);

    // The sparkle catches up with the slime long before it has run off.
    slime.pos = new Vec(3, 7);
    beast.pos = new Vec(3, 3);
    fight.startSwing(UP);
    run(47);

    expect(beast.defeated()).toBe(true);
  });

  it("hits nothing with the swing itself", () => {
    const { fight, enemy, run } = startFight(3, 8, {
      weapon: () => "sparkle_wand",
    });
    const beast = enemy("thistle_beast");
    // Inside the swing, which is 0.6875 wide to each side, and beside the way of
    // the sparkle, which is 0.3125 wide to each side.
    beast.pos = new Vec(3.65, 7.7);

    fight.startSwing(UP);
    run(15);

    expect(beast.hp).toBe(2);
  });

  it.each([
    {
      name: "at a pinecone that is not dizzy",
      start: { x: 3, y: 8 },
      dir: UP,
      // Its box touches the pinecone's, which ends at y = 2.8, on tick 47.
      ticks: 47,
      end: { x: 3, y: 3.09375 },
    },
    {
      name: "at a wall",
      start: { x: 2, y: 6 },
      dir: new Vec(-1, 0),
      // The wall ends at x = 1.
      ticks: 11,
      end: { x: 1.0625, y: 5.5 },
    },
    {
      name: "at the end of its range",
      start: { x: 2, y: 6 },
      dir: new Vec(1, 0),
      ticks: 64,
      end: { x: 8, y: 5.5 },
    },
  ])(
    "shoots a sparkle that hurts nobody and leaves a pop $name",
    ({ start, dir, ticks, end }) => {
      const { fight, enemy, run } = startFight(start.x, start.y, {
        weapon: () => "sparkle_wand",
        // The room has no pinecone, so its slime behaves like one.
        definitions: withChanged("sulky_slime", { behaviour: "roll", hp: 2 }),
      });

      fight.startSwing(dir);
      run(ticks - 1);
      expect(fight.shots).toHaveLength(1);
      expect(fight.effects.particles()).toEqual([]);
      run(1);

      expect(fight.shots).toEqual([]);
      expect(enemy("sulky_slime").hp).toBe(2);
      expect(fight.holding).toBe(false);
      expect(fight.effects.particles()).toEqual(
        Array.from({ length: 6 }, () => ({
          kind: "dot",
          pos: { x: expect.closeTo(end.x, 9), y: expect.closeTo(end.y, 9) },
          alpha: 1,
        })),
      );
    },
  );
});

describe("a lost petal", () => {
  it("regrows after 20 s without enemies near, counted from 5 s after the hit", () => {
    const { health, run } = startFight(2, 10.5);
    health.hit(1);

    run(24.5 * 60);
    expect(health.petals()).toBe(2);
    run(0.6 * 60);
    expect(health.petals()).toBe(3);
  });

  it.each([
    { distance: 5.9, petals: 2 },
    { distance: 6.1, petals: 3 },
  ])(
    "regrows only while no enemy is within 6 units: $petals petals after 30 s at $distance",
    ({ distance, petals }) => {
      const { health, run } = startFight(3, 3 + distance);
      health.hit(1);

      run(30 * 60);

      expect(health.petals()).toBe(petals);
    },
  );

  it("still counts as a fight on the next map", () => {
    const { clock, health } = startFight(2, 10.5);
    health.hit(1);

    const { fight, run } = startFight(2, 10.5, { clock, health });

    run(299);
    expect(fight.fighting()).toBe(true);
    run(1);
    expect(fight.fighting()).toBe(false);
  });
});

it("a fight is over when the only enemy near is defeated, also while that runs off", () => {
  const { fight, enemy, run } = startFight(3, 8, {
    weapon: () => "sparkle_wand",
  });
  expect(fight.fighting()).toBe(true);

  fight.startSwing(UP);
  run(47);

  expect(fight.enemies).toContain(enemy("sulky_slime"));
  expect(fight.fighting()).toBe(false);
});

describe("a critter without petals", () => {
  it("wakes 1.5 s later with all its petals, among all the enemies at their markers and the drops", () => {
    const { fight, player, health, wakes, enemy, run, swingDown } = startFight(
      5,
      9,
      {
        weapon: () => "sturdy_stick",
        definitions: withChanged("sulky_slime", { damage: 3 }),
      },
    );
    enemy("thistle_beast").pos = new Vec(5, 10);
    swingDown();
    const drops = [
      { itemId: "heart", pos: { x: 5, y: 10 } },
      { itemId: "berry", pos: { x: 5, y: 10 } },
    ];
    expect(fight.drops).toEqual(drops);
    run(60);
    expect(fight.enemies).toHaveLength(2);

    // So close to the slime that its hop takes all three petals.
    player.place(new Vec(2.4375, 3));
    for (let tick = 1; tick <= 100 && !health.napping(); tick++) {
      run(1);
    }
    expect(health.napping()).toBe(true);
    run(89);
    expect(health.petals()).toBe(0);
    expect(wakes).toEqual([]);
    fight.effects.add("hearts", player.pos);
    run(1);

    expect(health.petals()).toBe(3);
    expect(wakes).toEqual([{ x: 5, y: 9 }]);
    expect(
      fight.enemies.map(({ def, pos, hp }) => ({ id: def.id, at: pos, hp })),
    ).toEqual([
      { id: "sulky_slime", at: { x: 3, y: 3 }, hp: 1 },
      { id: "thistle_beast", at: { x: 13, y: 3 }, hp: 2 },
      { id: "grumpy_mushroom", at: { x: 8, y: 4.5 }, hp: 1 },
    ]);
    expect(fight.drops).toEqual(drops);
    expect(fight.effects.particles()).toEqual([]);
  });

  it("naps for the whole 1.5 s again the next time", () => {
    const { health, wakes, run } = startFight(2, 10.5);

    for (const wakesBefore of [0, 1]) {
      health.hit(3);
      // The first tick notices the nap.
      run(1 + 89);
      expect(wakes).toHaveLength(wakesBefore);
      run(1);
      expect(wakes).toHaveLength(wakesBefore + 1);
    }
  });

  it("loses its sparkles in flight and shoots no more while it naps", () => {
    const { fight, health, defeats, run } = startFight(3, 8, {
      weapon: () => "sparkle_wand",
    });
    fight.startSwing(UP);
    run(20);
    expect(fight.shots).toHaveLength(1);

    health.hit(3);
    run(1);

    expect(fight.shots).toEqual([]);
    expect(fight.startSwing(UP)).toBe(false);
    run(60);
    expect(fight.effects.particles()).toEqual([]);
    expect(defeats).toEqual([]);
  });

  it("hits nothing more with a swing that was under way", () => {
    const { fight, health, enemy, run } = startFight(5, 9);
    const beast = enemy("thistle_beast");
    fight.startSwing(DOWN);
    run(5);

    health.hit(3);
    run(1);
    beast.pos = new Vec(5, 10);
    run(9);

    expect(beast.hp).toBe(2);
  });

  it("wakes at the entrance until it has touched a checkpoint, and then in the middle of that", () => {
    const { player, health, wakes, run } = startFight(8, 19.5, {}, glowCave);
    health.hit(3);
    run(91);

    // The checkpoint reaches from (33, 16) to (35, 18).
    player.place(new Vec(33.5, 16.5));
    run(1);
    player.place(new Vec(35.5, 17));
    health.hit(3);
    run(91);

    expect(wakes).toEqual([
      { x: 8, y: 19.5 },
      { x: 34, y: 17 },
    ]);
  });
});
