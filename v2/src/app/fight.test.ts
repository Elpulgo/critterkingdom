import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type EnemyDef, parseEnemies } from "../rules/combat/enemies";
import { Health } from "../rules/combat/health";
import { Regrowth } from "../rules/combat/regrowth";
import type { Boss } from "../rules/entity/boss";
import { Player } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import { seededRng } from "../rules/random";
import { GameClock } from "../rules/tick";
import { parseMap } from "../rules/world/tilemap";
import { standingWalls, walkableArea } from "../rules/world/walls";
import { createFight, type Fight, type FightOptions } from "./fight";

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
/** A room of 16 by 12 cells with a wall around it and the Grub at (8, 3). */
const grubroom = parseMap(shipped("maps/grubroom.tmj"));
const definitions = parseEnemies(shipped("data/enemies.json"));

/**
 * The fight of the test room, or of another map, that the critter enters with
 * its feet at (x, y).
 */
function startFight(
  x: number,
  y: number,
  options: Partial<
    Pick<
      FightOptions,
      | "definitions"
      | "preset"
      | "peaceful"
      | "weapon"
      | "clock"
      | "health"
      | "friends"
      | "companion"
    >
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
  const befriended: string[] = [];
  const cleared: string[] = [];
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
    onRoomCleared: (roomId) => cleared.push(roomId),
    onBossBefriended: (bossId) => befriended.push(bossId),
    onWake: (wakePoint) => {
      wakes.push(wakePoint);
      player.place(wakePoint);
    },
    ...options,
  });

  /**
   * Runs ticks in which the critter stands still, or walks along move, or goes on
   * with its swing.
   */
  function run(ticks: number, move = STILL) {
    for (let i = 0; i < ticks; i++) {
      if (!fight.holding) {
        player.update(TICK, move, walkableArea(map));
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

  /** Runs until ready, for a minute at most, and keeps the critter's petals full. */
  function runUntil(ready: () => boolean) {
    for (let tick = 0; !ready(); tick++) {
      if (tick === 60 * 60) {
        throw new Error("waited for a minute");
      }
      health.heal(health.max());
      run(1);
    }
  }

  /** Takes every star of the boss, each as soon as it can be hit. */
  function beat(boss: Boss) {
    while (!boss.hungry()) {
      runUntil(() => boss.hit(1));
    }
  }

  return {
    fight,
    player,
    walls,
    health,
    clock,
    defeats,
    cleared,
    befriended,
    wakes,
    runUntil,
    beat,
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

describe("the boss of a map", () => {
  const NOTICED = { x: 8, y: 8 };
  const FAR = { x: 8, y: 10.5 };

  /** The Grub's room, with the critter at (x, y). */
  function enterGrubroom(
    { x, y }: { x: number; y: number },
    options: Parameters<typeof startFight>[2] = {},
  ) {
    const started = startFight(x, y, options, grubroom);
    return { ...started, grub: started.fight.bosses[0] };
  }

  /** The Grub's room with these bosses, object 2 on, all at (8, 3). */
  function grubroomWith(...bossIds: string[]) {
    const file = shipped("maps/grubroom.tmj") as {
      layers: { objects?: { type: string }[] }[];
    };
    for (const layer of file.layers) {
      layer.objects = layer.objects?.flatMap((object) =>
        object.type === "boss"
          ? bossIds.map((bossId, i) => ({
              ...object,
              id: 2 + i,
              properties: [{ name: "boss", type: "string", value: bossId }],
            }))
          : [object],
      );
    }
    return parseMap(file);
  }

  it.each([
    { preset: "explorer" as const, y: 5.5 },
    { preset: "little-explorer" as const, y: 4.5625 },
  ])("rolls at the speed of the preset: $preset", ({ preset, y }) => {
    const { grub, run } = enterGrubroom(NOTICED, { preset });

    // Noticed on tick 1, it rolls from tick 61 on, for half a second here.
    run(61 + 30);

    expect(grub.pos).toEqual({ x: 8, y: expect.closeTo(y, 9) });
  });

  it("is stopped by the walls of the map", () => {
    const { grub, run } = enterGrubroom(FAR);
    grub.pos = new Vec(8, 9);

    // It would roll 2 units in 24 ticks, but the wall begins at y = 11.
    run(61 + 30);

    expect(grub.pos).toEqual({ x: 8, y: expect.closeTo(11, 6) });
    expect(grub.stage()).toBe("spit_wind_up");
  });

  it("cannot be built when a marker names a boss that does not exist", () => {
    const map = grubroomWith("grumpy_badger");

    expect(() => startFight(8, 10.5, {}, map)).toThrow(
      'map object 2: no boss "grumpy_badger"',
    );
  });

  it("loses a star to one stick swing in each of five sulks, and none to a swing outside them", () => {
    const { fight, player, grub, run, runUntil } = enterGrubroom(NOTICED);
    expect(fight.bossStars()).toEqual({ left: 5, total: 5 });

    /** Swings at the Grub from the side on which the room has more space. */
    function swingAtGrub() {
      const above = grub.pos.y > 6;
      player.place(grub.pos.add(new Vec(0, above ? -1.5 : 0.95)));
      fight.startSwing(above ? DOWN : UP);
      run(15);
    }

    for (const left of [4, 3, 2, 1]) {
      runUntil(() => grub.stage() === "sulk");
      swingAtGrub();
      expect(fight.bossStars()).toEqual({ left, total: 5 });
      expect(grub.stage()).toBe("roll_wind_up");
      swingAtGrub();
      expect(fight.bossStars()).toEqual({ left, total: 5 });
    }
    runUntil(() => grub.stage() === "sulk");
    swingAtGrub();

    expect(grub.hungry()).toBe(true);
    expect(fight.bossStars()).toBeUndefined();
  });

  it("loses no star to a swing that does not reach it", () => {
    const { fight, player, grub, run, runUntil } = enterGrubroom(NOTICED);
    runUntil(() => grub.stage() === "sulk");
    grub.pos = new Vec(8, 3);

    // The swing up ends at y = 2.875, and the hurt-box of the Grub at y = 2.6.
    player.place(new Vec(8, 4.5));
    fight.startSwing(UP);
    run(15);

    expect(grub.stars()).toBe(5);
  });

  // The sparkle starts at (8, 6.9) and touches the Grub on tick 43.
  it.each([
    { stage: "sulk", stars: 4, pops: 0 },
    { stage: "spit_wind_up", stars: 5, pops: 1 },
  ])(
    "stops a sparkle, which takes a star only in the sulk: $stage",
    ({ stage, stars, pops }) => {
      const { fight, player, grub, run, runUntil } = enterGrubroom(NOTICED, {
        weapon: () => "sparkle_wand",
      });
      runUntil(() => grub.stage() === stage);
      grub.pos = new Vec(8, 3);
      player.place(new Vec(8, 7.4));

      fight.startSwing(UP);
      run(42);
      expect(fight.shots).toHaveLength(1);
      expect(grub.stars()).toBe(5);
      run(1);

      expect(fight.shots).toEqual([]);
      expect(grub.stars()).toBe(stars);
      expect(fight.effects.particles()).toHaveLength(6 * pops);
      expect(fight.holding).toBe(false);
    },
  );

  it.each(["hungry", "friend"])(
    "lets a sparkle fly past when it is %s",
    (state) => {
      const { fight, player, grub, run, beat } = enterGrubroom(NOTICED, {
        weapon: () => "sparkle_wand",
        friends: new Set(state === "friend" ? ["grumbling_grub"] : []),
      });
      if (state === "hungry") {
        beat(grub);
      }
      grub.pos = new Vec(8, 3);
      player.place(new Vec(8, 7.4));

      fight.startSwing(UP);
      run(60);

      expect(fight.shots).toHaveLength(1);
    },
  );

  it("takes one petal with a blob that touches the critter", () => {
    const { player, health, grub, run, runUntil } = enterGrubroom(NOTICED);
    runUntil(() => grub.stage() === "spit_wind_up");
    grub.pos = new Vec(8, 3);
    player.place(new Vec(8, 7));
    runUntil(() => grub.stage() === "spit");
    expect(health.petals()).toBe(3);

    for (let tick = 1; tick <= 120 && health.petals() === 3; tick++) {
      run(1);
    }

    expect(health.petals()).toBe(2);
    expect(grub.stage()).toBe("spit");
  });

  it("has all its stars again at its marker after the critter's nap", () => {
    const { fight, health, grub, run, runUntil } = enterGrubroom(NOTICED);
    runUntil(() => grub.hit(1));
    expect(fight.bossStars()).toEqual({ left: 4, total: 5 });
    grub.pos = new Vec(5, 6);

    runUntil(() => !health.invulnerable());
    health.hit(3);
    run(91);

    const [fresh] = fight.bosses;
    expect(fight.bossStars()).toEqual({ left: 5, total: 5 });
    expect(fresh.pos).toEqual({ x: 8, y: 3 });
    expect(fight.bossMarkerOf(fresh)).toMatchObject({
      objectId: 2,
      bossId: "grumbling_grub",
    });
  });

  it("stays a friend after a nap and on the next visit to its map", () => {
    const friends = new Set<string>();
    const { fight, player, health, grub, run, runUntil, beat } = enterGrubroom(
      NOTICED,
      { friends },
    );
    beat(grub);
    player.place(grub.pos);
    fight.feed();

    runUntil(() => !health.invulnerable());
    health.hit(3);
    run(91);

    expect(fight.bosses.map((boss) => boss.friend())).toEqual([true]);
    expect(fight.bosses[0].pos).toEqual({ x: 8, y: 3 });
    const nextVisit = enterGrubroom(NOTICED, { friends });
    expect(nextVisit.grub.friend()).toBe(true);
    expect(nextVisit.fight.bossStars()).toBeUndefined();
  });

  // The Grub is 7.5 units away: too far to notice the critter, or to be near.
  it.each([
    { name: "fights", friends: [], petals: 2 },
    { name: "is a friend", friends: ["grumbling_grub"], petals: 3 },
  ])(
    "keeps a lost petal from regrowing however far away it is, unless it is a friend: $petals petals after 30 s when it $name",
    ({ friends, petals }) => {
      const { health, run } = enterGrubroom(FAR, { friends: new Set(friends) });
      health.hit(1);

      run(30 * 60);

      expect(health.petals()).toBe(petals);
    },
  );

  it("is befriended once when it is hungry and in reach", () => {
    const friends = new Set<string>();
    const { fight, player, health, grub, befriended, runUntil, beat } =
      enterGrubroom(NOTICED, { friends });
    beat(grub);
    runUntil(() => !health.hurtWithin(5));
    expect(fight.fighting()).toBe(false);
    grub.pos = new Vec(8, 3);
    player.place(new Vec(8, 4.5));

    expect(fight.feed()).toBe(true);
    expect(fight.feed()).toBe(false);

    expect(grub.friend()).toBe(true);
    expect(befriended).toEqual(["grumbling_grub"]);
    expect([...friends]).toEqual(["grumbling_grub"]);
    // Three hearts side by side, and six sparkles, in the middle of the Grub.
    const at = (kind: string, x: number) => ({
      kind,
      pos: { x: expect.closeTo(x, 9), y: expect.closeTo(2, 9) },
      alpha: 1,
    });
    expect(fight.effects.particles()).toEqual([
      ...[7.625, 8, 8.375].map((x) => at("heart", x)),
      ...Array.from({ length: 6 }, () => at("sparkle", 8)),
    ]);
  });

  it.each([
    { name: "it still fights", beaten: false, distance: 1 },
    { name: "it is hungry but out of reach", beaten: true, distance: 1.6 },
  ])("is not fed while $name", ({ beaten, distance }) => {
    const friends = new Set<string>();
    const { fight, player, health, grub, befriended, runUntil, beat } =
      enterGrubroom(FAR, { friends });
    if (beaten) {
      player.place(new Vec(8, 8));
      beat(grub);
      runUntil(() => !health.hurtWithin(5));
    }
    player.place(grub.pos.add(new Vec(0, distance)));

    expect(fight.feed()).toBe(false);

    expect(grub.friend()).toBe(false);
    expect(grub.hungry()).toBe(beaten);
    expect(befriended).toEqual([]);
    expect(friends.size).toBe(0);
    expect(fight.effects.particles()).toEqual([]);
  });

  it.each([
    { first: "bristlecone", second: "grumbling_grub" },
    { first: "grumbling_grub", second: "bristlecone" },
  ])(
    "is fed before another hungry boss that stands farther away, whichever the map names first: $first",
    ({ first, second }) => {
      const map = grubroomWith(first, second);
      const { fight, player, befriended, beat } = startFight(8, 8, {}, map);
      fight.bosses.forEach(beat);
      player.place(new Vec(8, 6));
      for (const boss of fight.bosses) {
        const near = fight.bossMarkerOf(boss).bossId === "grumbling_grub";
        boss.pos = new Vec(8, near ? 7.2 : 4.6);
      }

      fight.feed();
      expect(befriended).toEqual(["grumbling_grub"]);
      fight.feed();
      expect(befriended).toEqual(["grumbling_grub", "bristlecone"]);
    },
  );
});

/**
 * The slime room of the glow cave reaches from (3, 2) to (15, 11), with a slime at
 * (5.5, 3.5) and one at (12.5, 3.5). Its doors are the cells (7, 11) and (8, 11)
 * below it, and (15, 5) and (15, 6) to its right.
 */
describe("a room with enemies that locks its doors", () => {
  const doorCells = [
    [7, 11],
    [8, 11],
    [15, 5],
    [15, 6],
  ];

  /** The fight of the glow cave with the critter's feet at (x, y). */
  function enterCave(x: number, y: number) {
    const cave = startFight(x, y, {}, glowCave);
    /** How many of the four cells of the slime room's doors are solid. */
    const shutCells = () =>
      doorCells.filter(([col, row]) => cave.walls.solid(col, row)).length;
    const slimes = () =>
      cave.fight.enemies.filter(({ def }) => def.id === "sulky_slime");
    return { ...cave, shutCells, slimes };
  }

  it("shuts the critter in the slime room of the glow cave until both slimes are defeated, and then stays open", () => {
    const { player, cleared, run, shutCells, slimes } = enterCave(8, 13);
    const [first, second] = slimes();

    // 0.075 units a tick: after 26 ticks its feet are still in the doorway.
    run(26, UP);
    expect(shutCells()).toBe(0);
    run(1, UP);
    expect(shutCells()).toBe(4);

    run(30, DOWN);
    expect(player.pos).toEqual({ x: 8, y: 11 });

    first.hit(1);
    run(1);
    expect(shutCells()).toBe(4);
    expect(cleared).toEqual([]);

    second.hit(1);
    run(1);
    expect(shutCells()).toBe(0);
    expect(cleared).toEqual(["slime_room"]);

    run(30, DOWN);
    expect(player.pos.y).toBeCloseTo(13.25);
    run(60, UP);
    expect(player.pos.y).toBeCloseTo(8.75);
    expect(shutCells()).toBe(0);
    expect(cleared).toEqual(["slime_room"]);
  });

  it("opens when the critter naps, and shuts again among the slimes that are back", () => {
    const { player, health, wakes, cleared, run, shutCells, slimes } =
      enterCave(8, 13);
    player.place(new Vec(8, 9));
    run(1);
    slimes()[0].hit(1);
    health.hit(3);
    run(91);
    expect(wakes).toEqual([{ x: 8, y: 13 }]);
    expect(shutCells()).toBe(0);
    expect(slimes()).toHaveLength(2);

    player.place(new Vec(8, 9));
    run(1);
    expect(shutCells()).toBe(4);
    expect(cleared).toEqual([]);

    slimes().forEach((slime) => slime.hit(1));
    run(1);
    expect(shutCells()).toBe(0);
    expect(cleared).toEqual(["slime_room"]);
  });

  it("stays open and empty after a nap once it is cleared, while the enemies elsewhere come back", () => {
    const { fight, player, health, cleared, run, shutCells, slimes } =
      enterCave(8, 9);
    slimes().forEach((slime) => slime.hit(1));
    fight.enemies.find(({ def }) => def.id === "thistle_beast")?.hit(2);
    run(61);
    expect(fight.enemies.map(({ def }) => def.id)).toEqual(["grumpy_mushroom"]);

    health.hit(3);
    run(91);
    player.place(new Vec(8, 9));
    run(1);

    expect(fight.enemies.map(({ def }) => def.id)).toEqual([
      "thistle_beast",
      "grumpy_mushroom",
    ]);
    expect(shutCells()).toBe(0);
    expect(cleared).toEqual(["slime_room"]);
  });

  /**
   * The test room with a room at its right wall, which only the thistle beast is
   * in, and a door in the cell (9, 3).
   */
  function withDen(locksDoors: boolean) {
    const tiled = shipped("maps/testroom.tmj") as {
      layers: { name: string; objects?: object[] }[];
    };
    const pixels = (x: number, y: number, width: number, height: number) => ({
      x: x * 128,
      y: y * 128,
      width: width * 128,
      height: height * 128,
    });
    const locks = { name: "locks_doors", value: locksDoors };
    const room = { name: "room", value: "den" };
    const den = [
      {
        id: 91,
        type: "room",
        name: "den",
        ...pixels(10, 1, 5, 10),
        properties: [locks],
      },
      {
        id: 92,
        type: "room_door",
        ...pixels(9, 3, 1, 1),
        properties: [room],
      },
    ];
    tiled.layers
      .find(({ name }) => name === "objects")
      ?.objects?.push(...(locksDoors ? den : den.slice(0, 1)));
    return parseMap(tiled);
  }

  it.each([
    {
      room: "locks, and is a fight however far away its enemy is",
      locksDoors: true,
      preset: "explorer",
      locked: true,
    },
    {
      room: "never locks without locks_doors",
      locksDoors: false,
      preset: "explorer",
      locked: false,
    },
    {
      room: "never locks on Little Explorer when its enemy is for explorers only",
      locksDoors: true,
      preset: "little-explorer",
      locked: false,
    },
  ] as const)("$room", ({ locksDoors, preset, locked }) => {
    // More than 6 units from every enemy.
    const start = startFight(14, 10.5, { preset }, withDen(locksDoors));
    const { fight, walls, cleared, run } = start;
    expect(fight.fighting()).toBe(false);

    run(1);

    expect(fight.fighting()).toBe(locked);
    expect(walls.solid(9, 3)).toBe(locked);
    expect(cleared).toEqual([]);
  });
});

describe("Peaceful mode", () => {
  /** The fight with the Grub at (8, 3), which notices the critter at (8, 8). */
  function enterGrubroom(peaceful = false) {
    const started = startFight(8, 8, { peaceful }, grubroom);
    return { ...started, grub: started.fight.bosses[0] };
  }

  it("keeps an enemy that the critter walks into from hurting it until the mode is turned off", () => {
    // The slime would hop on tick 37, and touches the critter from the start.
    const { fight, player, health, enemy, run } = startFight(2.4375, 3);
    const slime = enemy("sulky_slime");
    run(36);

    fight.setPeaceful(true);
    // 0.075 units a tick: through the slime and out on its other side.
    run(20, new Vec(1, 0));
    expect(player.pos.x).toBeCloseTo(3.9375, 9);
    run(300);
    expect(slime.asleep()).toBe(true);
    expect(slime.pos).toEqual({ x: 3, y: 3 });
    expect(health.petals()).toBe(3);

    fight.setPeaceful(false);
    expect(slime.asleep()).toBe(false);
    run(100);
    expect(health.petals()).toBe(2);
  });

  it("leaves a hungry boss hungry when it is turned off, until the critter's nap", () => {
    const { fight, health, run } = enterGrubroom(true);

    fight.setPeaceful(false);
    run(120);
    expect(fight.bosses[0].hungry()).toBe(true);

    health.hit(3);
    run(91);
    expect(fight.bossStars()).toEqual({ left: 5, total: 5 });
  });

  it("holds for the enemies and the boss of a map from the start, and for those that are back after a nap", () => {
    const meadow = startFight(8, 10.5, { peaceful: true });
    const den = enterGrubroom(true);
    const sleepers = () => meadow.fight.enemies.map((each) => each.asleep());
    expect(sleepers()).toEqual([true, true, true]);
    expect(den.fight.bosses[0].hungry()).toBe(true);

    for (const { health, run } of [meadow, den]) {
      health.hit(3);
      run(91);
    }

    expect(meadow.wakes).toHaveLength(1);
    expect(sleepers()).toEqual([true, true, true]);
    expect(den.wakes).toHaveLength(1);
    expect(den.fight.bosses[0].hungry()).toBe(true);
  });

  it("shuts no doors, but leaves those that are shut already until their room is cleared", () => {
    const { fight, cleared, run } = startFight(8, 9, {}, glowCave);
    const slimes = fight.enemies.filter(({ def }) => def.id === "sulky_slime");
    fight.setPeaceful(true);
    run(60);
    expect(fight.roomLocked("slime_room")).toBe(false);

    fight.setPeaceful(false);
    run(1);
    expect(fight.roomLocked("slime_room")).toBe(true);

    fight.setPeaceful(true);
    run(60);
    expect(fight.roomLocked("slime_room")).toBe(true);
    slimes.forEach((slime) => slime.hit(1));
    run(1);
    expect(fight.roomLocked("slime_room")).toBe(false);
    expect(cleared).toEqual(["slime_room"]);
  });

  it("lets a lost petal regrow beside a sleeping enemy", () => {
    const { health, run } = startFight(3, 5, { peaceful: true });
    health.hit(1);

    run(30 * 60);

    expect(health.petals()).toBe(3);
  });
});

/** The mushroom of the test room stands at (8, 4.5), so its middle is (8, 4). */
describe("the companion in a fight", () => {
  const toughMushroom = withChanged("grumpy_mushroom", { hp: 2 });
  const beside = { id: 1, pos: new Vec(9, 4.5) };
  /** How many bursts of each kind are under way, by one of their particles. */
  const kinds = (fight: Fight) => [
    ...new Set(fight.effects.particles().map(({ kind }) => kind)),
  ];

  it("nips the enemy near it every 3 s, which pops and in the end defeats it, without a hold or drops", () => {
    // The critter is too far away to be noticed.
    const { fight, defeats, enemy, run } = startFight(8, 10.5, {
      definitions: toughMushroom,
      companion: () => beside,
    });
    const mushroom = enemy("grumpy_mushroom");

    run(180);
    expect(mushroom.hp).toBe(2);
    run(1);
    expect(mushroom.hp).toBe(1);
    expect(kinds(fight)).toEqual(["dot"]);
    expect(fight.effects.particles()[0].pos).toEqual({ x: 8, y: 4 });
    expect(fight.holding).toBe(false);

    run(179);
    expect(defeats).toEqual([]);
    run(1);
    expect(defeats).toEqual(["grumpy_mushroom"]);
    expect(kinds(fight)).toEqual(["dot", "flower", "heart"]);
    expect(fight.holding).toBe(false);
    expect(fight.drops).toEqual([]);
  });

  it("waits the whole 3 s again when another companion takes over", () => {
    let companion = beside;
    const { enemy, run } = startFight(8, 10.5, {
      definitions: toughMushroom,
      companion: () => companion,
    });
    run(120);

    companion = { ...beside, id: 2 };
    run(180);
    expect(enemy("grumpy_mushroom").hp).toBe(2);
    run(1);
    expect(enemy("grumpy_mushroom").hp).toBe(1);
  });

  it("does not nip while the critter naps, and waits the whole 3 s again after it", () => {
    const { health, enemy, run } = startFight(8, 10.5, {
      definitions: toughMushroom,
      companion: () => beside,
    });
    run(170);
    health.hit(3);
    // The nap of 1.5 s, and the first tick after it.
    run(91 + 180);
    expect(enemy("grumpy_mushroom").hp).toBe(2);
    run(1);
    expect(enemy("grumpy_mushroom").hp).toBe(1);
  });

  it("leaves a boss alone, also when that sulks", () => {
    const { fight, runUntil } = startFight(
      8,
      8,
      { companion: () => ({ id: 1, pos: fight.bosses[0].pos }) },
      grubroom,
    );
    let sulked = 0;

    runUntil(() => fight.bosses[0].stage() === "sulk" && ++sulked > 60);

    expect(fight.bossStars()).toEqual({ left: 5, total: 5 });
  });

  it("neither nips nor cheers in Peaceful mode, and nips again 3 s after it", () => {
    const { fight, player, enemy, run, swingDown } = startFight(8, 10.5, {
      definitions: toughMushroom,
      peaceful: true,
      companion: () => beside,
    });
    const mushroom = enemy("grumpy_mushroom");
    run(600);
    expect(mushroom.hp).toBe(2);

    fight.setPeaceful(false);
    run(180);
    expect(mushroom.hp).toBe(2);
    run(1);
    expect(mushroom.hp).toBe(1);

    fight.setPeaceful(true);
    player.place(new Vec(8, 3.5));
    swingDown();
    expect(mushroom.defeated()).toBe(true);
    expect(kinds(fight)).not.toContain("sparkle");
    expect(fight.companionHop).toBe(0);
  });

  // The middle of the slime is (3, 2.5), 4.7 units from the critter.
  it("cheers with a sparkle and a hop of a second when the last enemy near the critter is defeated, not before", () => {
    const { fight, enemy, runUntil, run } = startFight(5.5, 6.5, {
      companion: () => spot,
    });
    const [slime, mushroom] = [enemy("sulky_slime"), enemy("grumpy_mushroom")];
    let spot = { id: 1, pos: mushroom.pos };
    runUntil(() => mushroom.defeated());
    expect(kinds(fight)).not.toContain("sparkle");
    expect(fight.companionHop).toBe(0);

    spot = { id: 1, pos: slime.pos };
    runUntil(() => slime.defeated());

    const sparkles = fight.effects
      .particles()
      .filter(({ kind }) => kind === "sparkle");
    expect(sparkles).toHaveLength(6);
    expect(sparkles[0].pos).toEqual(spot.pos.add(new Vec(0, -1)));
    run(30);
    expect(fight.companionHop).toBeCloseTo(0.375, 9);
    spot = { ...spot, id: 2 };
    expect(fight.companionHop).toBe(0);
    spot = { ...spot, id: 1 };
    run(30);
    expect(fight.companionHop).toBeCloseTo(0, 9);
  });

  it("does not cheer when an enemy is defeated far from the critter", () => {
    const { fight, enemy, run } = startFight(8, 10.5, {
      companion: () => beside,
    });

    run(181);

    expect(enemy("grumpy_mushroom").defeated()).toBe(true);
    expect(kinds(fight)).not.toContain("sparkle");
  });

  it("cheers a room only when its last enemy is defeated", () => {
    // The first slime is near the critter from the start. The other one sleeps, so
    // it stays out of the 5 units in which it would hold back a cheer in the open.
    const { fight, cleared, run, runUntil } = startFight(
      8,
      6.5,
      { companion: () => ({ id: 1, pos: slimes[0].pos }) },
      glowCave,
    );
    const slimes = fight.enemies.filter(({ def }) => def.id === "sulky_slime");
    slimes[1].sleep();
    runUntil(() => slimes[0].defeated());
    expect(fight.companionHop).toBe(0);
    expect(kinds(fight)).not.toContain("sparkle");

    slimes[1].hit(1);
    run(1);
    expect(cleared).toEqual(["slime_room"]);
    expect(kinds(fight)).toContain("sparkle");
  });

  it.each([
    { peaceful: false, sparkles: 12 },
    { peaceful: true, sparkles: 6 },
  ])(
    "cheers a boss that is befriended, but not in Peaceful mode: $peaceful",
    ({ peaceful, sparkles }) => {
      const friend = { id: 1, pos: new Vec(8, 5) };
      const { fight, player, beat } = startFight(
        8,
        8,
        { companion: () => friend },
        grubroom,
      );
      beat(fight.bosses[0]);
      fight.setPeaceful(peaceful);
      fight.effects.reset();
      player.place(fight.bosses[0].pos.add(new Vec(0, 1)));

      expect(fight.feed()).toBe(true);

      expect(
        fight.effects.particles().filter(({ kind }) => kind === "sparkle"),
      ).toHaveLength(sparkles);
    },
  );
});
