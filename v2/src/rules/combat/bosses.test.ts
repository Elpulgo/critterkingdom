import { describe, expect, it } from "vitest";
import { parseBossRewards } from "./bosses";

const grub = {
  id: "grumbling_grub",
  rewards: { items: ["glow_seed"], weapon: "sturdy_stick" },
};

describe("parseBossRewards", () => {
  it.each<{ name: string; entry: unknown; want: string }>([
    {
      name: "an empty boss id",
      entry: { id: "", rewards: { items: ["glow_seed"] } },
      want: "boss 1: empty id",
    },
    {
      name: "a boss id given twice",
      entry: { id: "grumbling_grub", rewards: { items: ["glow_seed"] } },
      want: 'boss 1 "grumbling_grub": duplicate id',
    },
    {
      name: "an empty reward item",
      entry: { id: "bristlecone", rewards: { items: ["glow_seed", ""] } },
      want: 'boss 1 "bristlecone": reward item 1 is empty',
    },
    {
      name: "a number for a reward item",
      entry: { id: "bristlecone", rewards: { items: ["glow_seed", 7] } },
      want:
        'boss 1 "bristlecone": field "rewards.items[1]" is a number, want a string',
    },
  ])("refuses $name, naming the entry", ({ entry, want }) => {
    expect(() => parseBossRewards([grub, entry])).toThrow(new Error(want));
  });

  it("gives each boss its reward items in order, and its weapon if any", () => {
    const bristlecone = {
      id: "bristlecone",
      rewards: { items: ["glow_seed", "splash_boots"] },
    };

    expect(parseBossRewards([grub, bristlecone])).toEqual(
      new Map([
        ["grumbling_grub", { items: ["glow_seed"], weapon: "sturdy_stick" }],
        ["bristlecone", { items: ["glow_seed", "splash_boots"], weapon: "" }],
      ]),
    );
  });
});
