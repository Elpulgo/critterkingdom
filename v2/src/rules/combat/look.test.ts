import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Phase } from "./behaviour";
import { parseEnemies } from "./enemies";
import { bossLook, enemyLook } from "./look";

const enemyIds = parseEnemies(
  JSON.parse(
    readFileSync(
      new URL("../../../../assets/data/enemies.json", import.meta.url),
      "utf8",
    ),
  ),
).map(({ id }) => id);

const PHASES: readonly Phase[] = ["idle", "telegraph", "attack", "recover"];

/** The look of an unhurt enemy. */
const lookOf = (id: string, phase: Phase, seconds = 0) =>
  enemyLook(id, phase, false, 0, seconds);

it.each(enemyIds)("shows the wind-up of %s", (id) => {
  // A quarter of a shake, where it is at its widest.
  const seconds = 1 / 48;

  expect(lookOf(id, "telegraph", seconds)).not.toEqual(
    lookOf(id, "idle", seconds),
  );
});

it("squashes the slime before its hop and stretches it in the air, and swells the mushroom", () => {
  expect(lookOf("sulky_slime", "telegraph")).toMatchObject({
    offset: { x: 0, y: 0, z: 0 },
    scale: { width: 1.15, height: 0.75 },
  });
  expect(lookOf("sulky_slime", "attack")).toMatchObject({
    // 3 of v1's world pixels.
    offset: { x: 0, y: 0.1875, z: 0 },
    scale: { width: 0.9, height: 1.1 },
  });
  expect(lookOf("grumpy_mushroom", "telegraph").scale).toEqual({
    width: 1.25,
    height: 1.25,
  });
});

it.each(["thistle_beast", "rolling_pinecone", "buzzy_bee"])(
  "shakes %s from side to side 12 times a second before its attack",
  (id) => {
    const sideAt = (seconds: number) =>
      lookOf(id, "telegraph", seconds).offset.x;

    // One of v1's world pixels to the right, then to the left, in each 1/12 s.
    expect(sideAt(1 / 48)).toBeCloseTo(0.0625, 9);
    expect(sideAt(3 / 48)).toBeCloseTo(-0.0625, 9);
    expect(sideAt(5 / 48)).toBeCloseTo(0.0625, 9);
  },
);

it.each(enemyIds)(
  "%s looks happy once defeated, whatever its phase, and white when just hit",
  (id) => {
    for (const phase of PHASES) {
      expect(enemyLook(id, phase, true, 0, 0)).toMatchObject({
        face: "happy",
        whiteness: 0,
      });
      expect(enemyLook(id, phase, false, 0, 0).face).toBe("default");
      expect(enemyLook(id, phase, false, 1, 0).whiteness).toBe(1);
    }
  },
);

it("shuts the eyes of a sleeping enemy", () => {
  expect(enemyLook("sulky_slime", "idle", false, 0, 0, true).face).toBe(
    "closed",
  );
});

/** Every stage of each boss: what it winds up to move with, and when it can be hit. */
const BOSSES = [
  {
    id: "grumbling_grub",
    moveWindUp: "roll_wind_up",
    others: ["idle", "roll", "spit_wind_up", "spit"],
    vulnerable: "sulk",
  },
  {
    id: "bristlecone",
    moveWindUp: "roll_wind_up",
    others: ["idle", "roll", "shed"],
    vulnerable: "dizzy",
  },
  {
    id: "cranky_crab",
    moveWindUp: "scuttle_wind_up",
    others: ["idle", "scuttle", "bubble_wind_up", "bubble_spit"],
    vulnerable: "tired",
  },
  {
    id: "queen_grumblebee",
    moveWindUp: "fly_wind_up",
    others: ["idle", "fly", "spit_wind_up", "spit"],
    vulnerable: "rest",
  },
];

/** The look of a boss that fights. */
const fighting = (id: string, stage: string, seconds = 0) =>
  bossLook(id, stage, false, false, seconds);

it.each(BOSSES)(
  "$id shakes from side to side 12 times a second before it moves",
  ({ id, moveWindUp }) => {
    const sideAt = (seconds: number) =>
      fighting(id, moveWindUp, seconds).offset.x;

    // One and a half of v1's world pixels to the right, then to the left.
    expect(sideAt(1 / 48)).toBeCloseTo(0.09375, 9);
    expect(sideAt(3 / 48)).toBeCloseTo(-0.09375, 9);
    expect(sideAt(5 / 48)).toBeCloseTo(0.09375, 9);
  },
);

it.each(BOSSES)(
  "$id is squashed, shuts its eyes and is marked only while it can be hit",
  ({ id, moveWindUp, others, vulnerable }) => {
    const squashed = { width: 1.05, height: 0.7 };

    expect(fighting(id, vulnerable)).toEqual({
      offset: { x: 0, y: 0, z: 0 },
      scale: squashed,
      face: "closed",
      marked: true,
    });
    for (const stage of [moveWindUp, ...others]) {
      const { scale, face, marked } = fighting(id, stage);
      expect(scale, stage).not.toEqual(squashed);
      expect({ face, marked }, stage).toEqual({
        face: "default",
        marked: false,
      });
    }
  },
);

it.each(BOSSES)(
  "$id stands still with a happy face when hungry or a friend, whatever its stage",
  ({ id, moveWindUp, others, vulnerable }) => {
    const happy = {
      offset: { x: 0, y: 0, z: 0 },
      scale: { width: 1, height: 1 },
      face: "happy",
      marked: false,
    };

    for (const stage of [moveWindUp, ...others, vulnerable]) {
      expect(bossLook(id, stage, true, false, 1 / 48), stage).toEqual(happy);
      expect(bossLook(id, stage, false, true, 1 / 48), stage).toEqual(happy);
    }
  },
);

it.each([
  // Half of the 32 and of the 48 world pixels of v1's pictures.
  { id: "grumbling_grub", height: 1 },
  { id: "bristlecone", height: 1.5 },
])("$id rolls about its middle, 8 radians a second", ({ id, height }) => {
  expect(fighting(id, "roll", 0.25).spin).toEqual({ turn: 2, height });
});

it.each([
  { id: "grumbling_grub", stage: "spit_wind_up" },
  { id: "cranky_crab", stage: "bubble_wind_up" },
  { id: "queen_grumblebee", stage: "spit_wind_up" },
])("$id swells before it spits", ({ id, stage }) => {
  expect(fighting(id, stage).scale).toEqual({ width: 1.1, height: 1.1 });
});
