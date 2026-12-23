import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { TICKS_PER_SECOND } from "../tick";
import { newBehaviour } from "./behaviour";
import type { EnemyDef } from "./enemies";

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

const beast: EnemyDef = {
  ...slime,
  id: "thistle_beast",
  behaviour: "charge",
  hp: 2,
  speed: 60,
  telegraphSeconds: 0.8,
};

describe("newBehaviour", () => {
  it.each<{ name: string; change: object; want: string }>([
    {
      name: "a behaviour it does not know",
      change: { behaviour: "wobble" },
      want: 'enemy "sulky_slime": unknown behaviour "wobble"',
    },
    {
      name: "a telegraph under 0.6 s",
      change: { telegraphSeconds: 0.59 },
      want: 'enemy "sulky_slime": telegraph 0.59 is below the minimum 0.6',
    },
    {
      name: "a charge without speed",
      change: { behaviour: "charge", speed: 0 },
      want: 'enemy "sulky_slime": charge needs a positive speed, got 0',
    },
  ])("rejects $name, naming the enemy", ({ change, want }) => {
    expect(() => newBehaviour({ ...slime, ...change }, () => 0)).toThrow(
      new Error(want),
    );
  });
});

describe.each([
  { def: slime, telegraphTicks: 36, cycleTicks: 36 + 30 + 36 },
  { def: beast, telegraphTicks: 48, cycleTicks: 48 + 72 + 60 },
])("$def.behaviour", ({ def, telegraphTicks, cycleTicks }) => {
  const self = new Vec(6.25, 6.25);
  /** Inside every notice range. */
  const critter = new Vec(7.5, 6.25);

  it("hurts nothing until its telegraph has run, stepped every millisecond", () => {
    let ms = 5000;
    const behaviour = newBehaviour(def, () => ms / 1000);

    for (; ms < 5000 + def.telegraphSeconds * 1000; ms++) {
      expect(behaviour.step(self, critter), `at ${ms} ms`).toMatchObject({
        phase: "telegraph",
        hazards: [],
      });
    }
    const { phase, hazards } = behaviour.step(self, critter);
    expect(phase).toBe("attack");
    expect(hazards).toHaveLength(1);
  });

  it("hurts nothing in one long step to a microsecond before its telegraph has run", () => {
    let now = 5;
    const behaviour = newBehaviour(def, () => now);
    behaviour.step(self, critter);

    now = 5 + def.telegraphSeconds - 1e-6;

    expect(behaviour.step(self, critter)).toMatchObject({
      phase: "telegraph",
      hazards: [],
    });
  });

  it("winds up for a whole number of ticks and hurts only in its attack, whenever it notices the critter", () => {
    for (let noticed = 0; noticed < 60; noticed++) {
      let tick = noticed;
      const behaviour = newBehaviour(def, () => tick / TICKS_PER_SECOND);

      let firstAttack: number | undefined;
      for (; tick < noticed + cycleTicks; tick++) {
        const { phase, hazards } = behaviour.step(self, critter);
        expect(hazards.length > 0, `${phase} at tick ${tick}`).toBe(
          phase === "attack",
        );
        if (phase === "attack") {
          firstAttack ??= tick - noticed;
        }
      }
      expect(firstAttack, `noticed at tick ${noticed}`).toBe(telegraphTicks);
      // The rest is over: the next wind-up starts on time.
      expect(behaviour.step(self, critter).phase).toBe("telegraph");
    }
  });
});
