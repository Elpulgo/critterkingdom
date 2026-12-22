import { describe, expect, it } from "vitest";
import { forPreset, parseEnemies } from "./enemies";
import type { EnemyDef, EnemyOverrides, Preset } from "./enemies";

const slime = {
  id: "sulky_slime",
  behaviour: "hop_toward",
  hp: 1,
  damage: 1,
  speed: 30,
  telegraphSeconds: 0.6,
};

const beast = {
  id: "thistle_beast",
  name: { en: "Thistle Beast", sv: "Tistelbest" },
  sprite: "enemies/thistle_beast",
  behaviour: "charge",
  hp: 2,
  damage: 1,
  speed: 60,
  telegraphSeconds: 0.8,
  drops: [{ item: "heart", chance: 0.5 }],
  littleExplorer: { hp: 1, damage: 1, speed: 40 },
};

/**
 * Parses a file with a valid slime first and then the beast with change
 * applied. A field changed to undefined is missing from the file.
 */
function parseWithBeast(change: Record<string, unknown>): EnemyDef[] {
  const file = JSON.stringify([slime, { ...beast, ...change }]);
  return parseEnemies(JSON.parse(file));
}

describe("parseEnemies", () => {
  it.each<{ name: string; change: Record<string, unknown>; want: string }>([
    {
      name: "a missing id, by its position",
      change: { id: undefined },
      want: "enemy 1: missing id",
    },
    {
      name: "a duplicate id",
      change: { id: "sulky_slime" },
      want: 'enemy "sulky_slime": duplicate id',
    },
    {
      name: "an unknown behaviour",
      change: { behaviour: "fly" },
      want: 'enemy "thistle_beast": unknown behaviour "fly"',
    },
    {
      name: "a missing behaviour",
      change: { behaviour: undefined },
      want: 'enemy "thistle_beast": unknown behaviour ""',
    },
    {
      name: "zero hp",
      change: { hp: 0 },
      want: 'enemy "thistle_beast": hp 0 is not positive',
    },
    {
      name: "negative damage",
      change: { damage: -1 },
      want: 'enemy "thistle_beast": damage -1 is not positive',
    },
    {
      name: "zero speed for a charge",
      change: { speed: 0 },
      want: 'enemy "thistle_beast": speed 0 is not positive',
    },
    {
      name: "negative speed for a puff",
      change: { behaviour: "puff", speed: -5 },
      want: 'enemy "thistle_beast": speed -5 is not positive',
    },
    {
      name: "zero spore speed for a puff",
      change: { behaviour: "puff", speed: 0 },
      want: 'enemy "thistle_beast": speed 0 is not positive',
    },
    {
      name: "zero speed for a roll",
      change: { behaviour: "roll", speed: 0 },
      want: 'enemy "thistle_beast": speed 0 is not positive',
    },
    {
      name: "a telegraph of 0.59 seconds",
      change: { telegraphSeconds: 0.59 },
      want:
        'enemy "thistle_beast": telegraphSeconds 0.59 is below the minimum 0.6',
    },
    {
      name: "a missing telegraph",
      change: { telegraphSeconds: undefined },
      want:
        'enemy "thistle_beast": telegraphSeconds 0 is below the minimum 0.6',
    },
    {
      name: "a drop with an empty item",
      change: { drops: [{ item: "", chance: 0.5 }] },
      want: 'enemy "thistle_beast": drop 0: empty item',
    },
    {
      name: "a drop with a chance of 0",
      change: { drops: [{ item: "heart", chance: 0 }] },
      want: 'enemy "thistle_beast": drop 0 "heart": chance 0 is outside (0, 1]',
    },
    {
      name: "a drop with a chance above 1",
      change: { drops: [{ item: "heart", chance: 1.01 }] },
      want:
        'enemy "thistle_beast": drop 0 "heart": chance 1.01 is outside (0, 1]',
    },
    {
      name: "a little explorer hp of 0",
      change: { littleExplorer: { hp: 0, damage: 1, speed: 40 } },
      want: 'enemy "thistle_beast": littleExplorer hp 0 is not positive',
    },
    {
      name: "a little explorer damage of -1",
      change: { littleExplorer: { hp: 1, damage: -1, speed: 40 } },
      want: 'enemy "thistle_beast": littleExplorer damage -1 is not positive',
    },
    {
      name: "a little explorer speed of 0 for a charge",
      change: { littleExplorer: { hp: 1, damage: 1, speed: 0 } },
      want: 'enemy "thistle_beast": littleExplorer speed 0 is not positive',
    },
    {
      name: "a little explorer spore speed of 0 for a puff",
      change: { behaviour: "puff", littleExplorer: { speed: 0 } },
      want: 'enemy "thistle_beast": littleExplorer speed 0 is not positive',
    },
  ])("rejects $name, naming the enemy", ({ change, want }) => {
    expect(() => parseWithBeast(change)).toThrow(new Error(want));
  });

  it.each<{ name: string; change: Record<string, unknown>; want: string }>([
    {
      name: "half a point of hp",
      change: { hp: 1.5 },
      want: 'field "hp" is 1.5, want a whole number',
    },
    {
      name: "text for a number",
      change: { speed: "fast" },
      want: 'field "speed" is a string, want a number',
    },
    {
      name: "an object for a list",
      change: { drops: { item: "heart", chance: 0.5 } },
      want: 'field "drops" is an object, want a list',
    },
    {
      name: "text for a drop",
      change: { drops: [{ item: "heart", chance: 0.5 }, "berry"] },
      want: 'field "drops[1]" is a string, want an object',
    },
    {
      name: "text for a drop's chance",
      change: { drops: [{ item: "heart", chance: "0.5" }] },
      want: 'field "drops[0].chance" is a string, want a number',
    },
    {
      name: "half a point of damage for little explorer",
      change: { littleExplorer: { damage: 0.5 } },
      want: 'field "littleExplorer.damage" is 0.5, want a whole number',
    },
  ])("rejects $name, naming the field", ({ change, want }) => {
    expect(() => parseWithBeast(change)).toThrow(
      new Error(`enemy "thistle_beast": ${want}`),
    );
  });

  it.each<{ name: string; change: Record<string, unknown>; want: object }>([
    {
      name: "a telegraph of exactly 0.6 seconds",
      change: { telegraphSeconds: 0.6 },
      want: { ...beast, telegraphSeconds: 0.6 },
    },
    {
      name: "a chance of 1 for a drop that always happens",
      change: { drops: [{ item: "heart", chance: 1 }] },
      want: { ...beast, drops: [{ item: "heart", chance: 1 }] },
    },
    {
      name: "no little explorer overrides",
      change: { littleExplorer: undefined },
      want: { ...beast, littleExplorer: undefined },
    },
  ])("accepts $name", ({ change, want }) => {
    const wantSlime = {
      ...slime,
      name: { en: "", sv: "" },
      sprite: "",
      drops: [],
      littleExplorer: undefined,
    };
    expect(parseWithBeast(change)).toEqual([wantSlime, want]);
  });
});

describe("forPreset", () => {
  const full: EnemyOverrides = { hp: 1, damage: 1, speed: 40 };

  function enemyWith(littleExplorer: EnemyOverrides | undefined): EnemyDef {
    return {
      id: "thistle_beast",
      name: { en: "Thistle Beast", sv: "Tistelbest" },
      sprite: "enemies/thistle_beast",
      behaviour: "charge",
      hp: 3,
      damage: 2,
      speed: 60,
      telegraphSeconds: 0.8,
      drops: [
        { item: "heart", chance: 0.5 },
        { item: "berry", chance: 0.3 },
      ],
      littleExplorer,
    };
  }

  it.each<{
    name: string;
    overrides: EnemyOverrides | undefined;
    preset: Preset;
    want: { hp: number; damage: number; speed: number };
  }>([
    {
      name: "explorer keeps the base values even with overrides",
      overrides: full,
      preset: "explorer",
      want: { hp: 3, damage: 2, speed: 60 },
    },
    {
      name: "explorer keeps the base values without overrides",
      overrides: undefined,
      preset: "explorer",
      want: { hp: 3, damage: 2, speed: 60 },
    },
    {
      name: "little explorer applies every override",
      overrides: full,
      preset: "little-explorer",
      want: { hp: 1, damage: 1, speed: 40 },
    },
    {
      name: "little explorer applies only the hp override",
      overrides: { hp: 1 },
      preset: "little-explorer",
      want: { hp: 1, damage: 2, speed: 60 },
    },
    {
      name: "little explorer applies only the damage override",
      overrides: { damage: 1 },
      preset: "little-explorer",
      want: { hp: 3, damage: 1, speed: 60 },
    },
    {
      name: "little explorer applies only the speed override",
      overrides: { speed: 40 },
      preset: "little-explorer",
      want: { hp: 3, damage: 2, speed: 40 },
    },
    {
      name:
        "little explorer with an empty override block keeps the base values",
      overrides: {},
      preset: "little-explorer",
      want: { hp: 3, damage: 2, speed: 60 },
    },
    {
      name: "little explorer without an override block keeps the base values",
      overrides: undefined,
      preset: "little-explorer",
      want: { hp: 3, damage: 2, speed: 60 },
    },
  ])("$name", ({ overrides, preset, want }) => {
    const enemy = enemyWith(overrides);

    expect(forPreset(enemy, preset)).toEqual({
      ...enemyWith(overrides),
      ...want,
    });
    expect(enemy).toEqual(enemyWith(overrides));
  });
});
