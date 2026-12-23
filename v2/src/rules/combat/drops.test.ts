import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { parsePotDrops, rollDrops } from "./drops";

const heart = { item: "heart", chance: 0.5 };

describe("parsePotDrops", () => {
  it.each<{ name: string; drop: unknown; want: string }>([
    {
      name: "a chance of 0",
      drop: { item: "berry", chance: 0 },
      want: 'pots: drop 1 "berry": chance 0 is outside (0, 1]',
    },
    {
      name: "a chance above 1",
      drop: { item: "berry", chance: 1.01 },
      want: 'pots: drop 1 "berry": chance 1.01 is outside (0, 1]',
    },
    {
      name: "an empty item",
      drop: { item: "", chance: 0.2 },
      want: "pots: drop 1: empty item",
    },
  ])("refuses a drop with $name, naming the drop", ({ drop, want }) => {
    expect(() => parsePotDrops({ drops: [heart, drop] })).toThrow(
      new Error(want),
    );
  });

  it("returns a valid table in order", () => {
    const berry = { item: "berry", chance: 1 };

    expect(parsePotDrops({ drops: [heart, berry] })).toEqual([
      { item: "heart", chance: 0.5 },
      { item: "berry", chance: 1 },
    ]);
  });
});

describe("rolling a drop table", () => {
  it("rolls each entry on its own, in the order of the table", () => {
    // Seed 3 draws 0.72 0.04 | 0.46 0.07 | 0.76 0.48 | 0.49 0.16 | 0.26 0.55,
    // one for each entry: the heart drops below 0.5 and the berry below 0.2.
    const rng = seededRng(3);
    const table = [heart, { item: "berry", chance: 0.2 }];

    const rolls = Array.from({ length: 5 }, () => rollDrops(table, rng));

    expect(rolls).toEqual([
      ["berry"],
      ["heart", "berry"],
      [],
      ["heart", "berry"],
      ["heart"],
    ]);
  });

  it("always leaves a drop with a chance of 1", () => {
    const rng = seededRng(7);
    const table = [{ item: "heart", chance: 1 }];

    const rolls = Array.from({ length: 1000 }, () => rollDrops(table, rng));

    expect(rolls.filter((items) => items.join() !== "heart")).toEqual([]);
  });

  it("leaves nothing and draws nothing for an empty table", () => {
    const rng = seededRng(1);

    expect(rollDrops([], rng)).toEqual([]);
    expect(rng()).toBe(seededRng(1)());
  });
});
