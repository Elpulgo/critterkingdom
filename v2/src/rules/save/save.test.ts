import { describe, expect, it } from "vitest";
import { decode, encode } from "./save";
import type { SaveGame } from "./save";

const pip = { name: "Pip", species: "fox", colour: "red" };

/** A save with no playthrough yet and no preset picked. */
const newGame: SaveGame = { version: 3, critter: pip, preset: "" };

/**
 * A playthrough with the Missing Hat done, Berry Pie at 2 of 5 berries and
 * three meadow objects picked up.
 */
const gameInProgress: SaveGame = {
  version: 3,
  critter: pip,
  preset: "",
  progress: {
    map: "meadow",
    x: 19.53125,
    y: 9.25,
    session: {
      quests: {
        quests: {
          missing_hat: { status: "done" },
          berry_pie: { status: "active", step: 1, count: 2 },
        },
      },
      inventory: { items: { berry: 2 }, stickers: ["hat_finder"] },
      picked: [
        { map: "meadow", object: 3 },
        { map: "meadow", object: 7 },
        { map: "meadow", object: 12 },
      ],
    },
  },
};

describe("a save game", () => {
  it.each<{ name: string; save: SaveGame }>([
    { name: "a new game", save: newGame },
    { name: "a game in progress", save: gameInProgress },
    {
      name: "a game in progress with a picked preset",
      save: { ...gameInProgress, preset: "little-explorer" },
    },
  ])("reads back as it was written: $name", ({ save }) => {
    expect(decode(encode(save))).toEqual(save);
  });

  it("is always written at the current version", () => {
    const stale: SaveGame = { ...newGame, version: 99 };

    expect(JSON.parse(encode(stale))).toEqual({ version: 3, critter: pip });
  });

  it("leaves out the progress and the preset it does not have", () => {
    expect(Object.keys(JSON.parse(encode(newGame)))).toEqual([
      "version",
      "critter",
    ]);
  });

  it("is not written with a position that JSON cannot hold", () => {
    const lost = {
      ...gameInProgress,
      progress: { map: "meadow", x: NaN, y: 1 },
    };

    expect(() => encode(lost)).toThrow("not finite");
  });

  it("reads a missing field as empty", () => {
    expect(decode('{"version":3,"progress":{"map":"meadow"}}')).toEqual({
      version: 3,
      critter: { name: "", species: "", colour: "" },
      preset: "",
      progress: { map: "meadow", x: 0, y: 0 },
    });
  });

  it.each([
    { name: "empty input", text: "" },
    { name: "truncated JSON", text: '{"version":3' },
    { name: "JSON null", text: "null" },
    { name: "a JSON list", text: "[1,2,3]" },
    { name: "no version", text: '{"critter":{"name":"Pip"}}' },
    { name: "a null version", text: '{"version":null,"critter":{}}' },
    { name: "a text as version", text: '{"version":"3","critter":{}}' },
    { name: "a fractional version", text: '{"version":1.5,"critter":{}}' },
    { name: "version 0", text: '{"version":0,"critter":{}}' },
    { name: "a number as critter", text: '{"version":3,"critter":123}' },
    { name: "a number as name", text: '{"version":3,"critter":{"name":42}}' },
    { name: "a number as preset", text: '{"version":3,"preset":1}' },
    { name: "a list as progress", text: '{"version":3,"progress":[]}' },
    { name: "a text as x", text: '{"version":3,"progress":{"x":"1"}}' },
    { name: "an infinite y", text: '{"version":3,"progress":{"y":1e999}}' },
    {
      name: "a list as session",
      text: '{"version":3,"progress":{"session":[]}}',
    },
  ])("is corrupt with $name", ({ text }) => {
    expect(() => decode(text)).toThrow(
      expect.objectContaining({ name: "SaveError", code: "corrupt" }),
    );
  });

  it("from a newer version of the game is not taken for corrupt", () => {
    expect(() => decode('{"version":4,"critter":{"name":"Pip"}}')).toThrow(
      expect.objectContaining({ name: "SaveError", code: "newer-version" }),
    );
  });
});
