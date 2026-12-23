import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Phase } from "./behaviour";
import { parseEnemies } from "./enemies";
import { enemyLook } from "./look";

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
