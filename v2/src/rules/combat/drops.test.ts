import { describe, expect, it } from "vitest";
import { parsePotDrops } from "./drops";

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
