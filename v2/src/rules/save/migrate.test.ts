import { describe, expect, it } from "vitest";
import { decode } from "./save";

const pip = { name: "Pip", species: "fox", colour: "red" };

describe("a version 1 save", () => {
  it("loads as a current save with its critter and no preset", () => {
    const text = '{"version":1,"name":"Pip","species":"fox","colour":"red"}';

    expect(decode(text)).toEqual({ version: 3, critter: pip, preset: "" });
  });

  it.each([
    {
      name: "the name is a number",
      text: '{"version":1,"name":42,"species":"fox","colour":"red"}',
    },
    {
      name: "the species is an object",
      text: '{"version":1,"name":"Pip","species":{"kind":"fox"},"colour":"red"}',
    },
    {
      name: "the colour is null",
      text: '{"version":1,"name":"Pip","species":"fox","colour":null}',
    },
  ])("is corrupt, not half migrated, when $name", ({ text }) => {
    expect(() => decode(text)).toThrow(
      expect.objectContaining({ name: "SaveError", code: "corrupt" }),
    );
  });
});

describe("a version 2 save", () => {
  const session = {
    quests: { quests: { berry_pie: { status: "active", count: 2 } } },
    picked: [{ map: "meadow", object: 3 }],
  };

  it("loads with its position in tiles and all else unchanged", () => {
    const text = JSON.stringify({
      version: 2,
      critter: pip,
      progress: { map: "meadow", x: 160, y: 88, session },
      preset: "explorer",
    });

    expect(decode(text)).toEqual({
      version: 3,
      critter: pip,
      preset: "explorer",
      progress: { map: "meadow", x: 10, y: 5.5, session },
    });
  });

  it("without a playthrough has no progress after loading either", () => {
    const text = JSON.stringify({ version: 2, critter: pip });

    expect(decode(text)).toEqual({ version: 3, critter: pip, preset: "" });
  });

  it("is corrupt when the position is not a number", () => {
    const text = '{"version":2,"progress":{"map":"meadow","x":"160","y":88}}';

    expect(() => decode(text)).toThrow(
      expect.objectContaining({ name: "SaveError", code: "corrupt" }),
    );
  });
});
