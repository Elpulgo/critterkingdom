import { describe, expect, it } from "vitest";
import { mapNeeds } from "./mapNeeds";

function mapObject(type: string, property: string, value: string) {
  return { type, properties: [{ name: property, type: "string", value }] };
}

describe("mapNeeds", () => {
  it("needs the map's music, its villagers and each map a warp leads to, once", () => {
    const needs = mapNeeds({
      properties: [
        { name: "biome", value: "village" },
        { name: "music", value: "village" },
      ],
      layers: [
        { name: "ground" },
        {
          name: "objects",
          objects: [
            mapObject("warp", "target_map", "house"),
            mapObject("npc", "id", "mayor_owl"),
            mapObject("warp", "target_map", "meadow"),
            mapObject("item", "id", "apple"),
            mapObject("npc", "id", "pip_mouse"),
            mapObject("warp", "target_map", "house"),
          ],
        },
      ],
    });

    expect(needs).toEqual({
      assets: {
        music: "audio/music/village.ogg",
        npcSheets: ["npcs/mayor_owl", "npcs/pip_mouse"],
      },
      neighbours: ["house", "meadow"],
    });
  });

  it("needs nothing for a map without properties or objects", () => {
    expect(mapNeeds({ layers: [{ name: "ground" }] })).toEqual({
      assets: { npcSheets: [] },
      neighbours: [],
    });
  });
});
