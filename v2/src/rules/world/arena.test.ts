import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { arenaFocus, fightingBoss } from "./arena";

describe("the point the camera looks at in a boss fight", () => {
  const critter = new Vec(10, 10);

  it.each([
    {
      name: "is 40 % of the way to a boss that is near",
      boss: new Vec(13, 6),
      want: new Vec(11.2, 8.4),
    },
    {
      name: "is never more than 3 tiles from the critter",
      boss: new Vec(14.8, 3.6),
      want: new Vec(11.8, 7.6),
    },
    {
      name: "still takes in a boss exactly 9 tiles away",
      boss: new Vec(10, 19),
      want: new Vec(10, 13),
    },
    {
      name: "is the critter when the boss is more than 9 tiles away",
      boss: new Vec(10, 19.1),
      want: critter,
    },
    {
      name: "is the critter on a map without a boss",
      boss: undefined,
      want: critter,
    },
  ])("$name", ({ boss, want }) => {
    const focus = arenaFocus(critter, boss);

    expect(focus.x).toBeCloseTo(want.x, 10);
    expect(focus.y).toBeCloseTo(want.y, 10);
  });

  it("leaves out a hungry boss and a friend, and takes the first that fights", () => {
    const hungry = { id: "hungry", hungry: true, friend: false };
    const friend = { id: "friend", hungry: false, friend: true };
    const first = { id: "first", hungry: false, friend: false };
    const second = { id: "second", hungry: false, friend: false };

    expect(fightingBoss([hungry, friend])).toBeUndefined();
    expect(fightingBoss([hungry, friend, first, second])).toBe(first);
  });
});
