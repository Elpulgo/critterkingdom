import { describe, expect, it } from "vitest";
import { parseCatalog } from "./catalog";

const berry = {
  id: "berry",
  name: { en: "Berry", sv: "Bär" },
  icon: "berry",
};

describe("parseCatalog", () => {
  // The Go table's "malformed json" row is not here: parseCatalog takes what
  // JSON.parse returned, so malformed text never reaches it.
  it.each<{ name: string; json: unknown; want: string }>([
    {
      name: "a duplicate id",
      json: [berry, berry],
      want: 'item 1 "berry": duplicate id',
    },
    {
      name: "an empty id",
      json: [{ ...berry, id: "" }],
      want: 'item 0 "": empty id',
    },
    {
      name: "a missing en name",
      json: [{ ...berry, name: { sv: "Bär" } }],
      want: 'item 0 "berry": missing en name',
    },
    {
      name: "a missing sv name",
      json: [{ ...berry, name: { en: "Berry" } }],
      want: 'item 0 "berry": missing sv name',
    },
    {
      name: "a missing icon",
      json: [{ id: "berry", name: { en: "Berry", sv: "Bär" } }],
      want: 'item 0 "berry": missing icon',
    },
    {
      name: "an unknown ability",
      json: [
        { ...berry, ability: "" },
        {
          id: "torch",
          name: { en: "Torch", sv: "Fackla" },
          icon: "torch",
          ability: "glow",
        },
      ],
      want: 'item 1 "torch": unknown ability "glow"',
    },
  ])("rejects $name, naming the item", ({ json, want }) => {
    expect(() => parseCatalog(json)).toThrow(new Error(want));
  });

  it.each<{ name: string; json: unknown; want: string }>([
    {
      name: "text for a flag",
      json: [{ ...berry, key: "yes" }],
      want: 'item 0 "berry": field "key" is a string, want a boolean',
    },
    {
      name: "a number for a text",
      json: [{ ...berry, icon: 7 }],
      want: 'item 0 "berry": field "icon" is a number, want a string',
    },
    {
      name: "a number for an id",
      json: [{ ...berry, id: 7 }],
      want: 'item 0: field "id" is a number, want a string',
    },
    {
      name: "text for an object",
      json: [{ ...berry, name: "Berry" }],
      want: 'item 0 "berry": field "name" is a string, want an object',
    },
    {
      name: "a list for a text inside an object",
      json: [{ ...berry, name: { en: "Berry", sv: ["Bär"] } }],
      want: 'item 0 "berry": field "name.sv" is a list, want a string',
    },
  ])("rejects $name, naming the field", ({ json, want }) => {
    expect(() => parseCatalog(json)).toThrow(new Error(want));
  });

  it.each<{ name: string; json: unknown; want: string }>([
    {
      name: "a file that is not a list",
      json: { items: [berry] },
      want: "item catalog: want a list, got an object",
    },
    {
      name: "an item that is not an object",
      json: [berry, "cookie"],
      want: "item 1: want an object, got a string",
    },
  ])("rejects $name", ({ json, want }) => {
    expect(() => parseCatalog(json)).toThrow(new Error(want));
  });

  it("tells each item's ability, pickup image and whether it is a hat", () => {
    const catalog = parseCatalog([
      { ...berry, snack: true, pickup: "icons/berry_64" },
      {
        id: "glow_hat",
        name: { en: "Glow Hat", sv: "Lyshatt" },
        icon: "hat",
        key: true,
        ability: "light",
        hat: true,
      },
    ]);

    const wantBerry = { ...berry, key: false, snack: true };
    const wantHat = {
      id: "glow_hat",
      name: { en: "Glow Hat", sv: "Lyshatt" },
      icon: "hat",
      key: true,
      snack: false,
    };
    expect(catalog.items()).toEqual([wantBerry, wantHat]);
    expect(catalog.item("glow_hat")).toEqual(wantHat);
    expect(catalog.item("bery")).toBeUndefined();
    expect(catalog.ability("glow_hat")).toBe("light");
    expect(catalog.ability("berry")).toBeUndefined();
    expect(catalog.pickups()).toEqual(new Map([["berry", "icons/berry_64"]]));
    expect(catalog.hats()).toEqual([wantHat]);
    expect(catalog.isHat("glow_hat")).toBe(true);
    expect(catalog.isHat("berry")).toBe(false);
  });
});
