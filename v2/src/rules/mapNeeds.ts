/** The parts of a Tiled map file that tell what the map needs. */
export interface MapJson {
  properties?: TiledProperty[];
  layers: { name: string; objects?: TiledObject[] }[];
}

/** Tiled writes an object's type as type or, since 1.9, as class. */
interface TiledObject {
  type?: string;
  class?: string;
  properties?: TiledProperty[];
}

interface TiledProperty {
  name: string;
  value: unknown;
}

/** What to load for a map, and which maps to load ahead. */
export interface MapNeeds {
  assets: {
    /** The logical path of the map's music; absent when the map is silent. */
    music?: string;
    /** The folder under sprites/ of each villager, such as npcs/mayor_owl. */
    npcSheets: string[];
  };
  /** The names of the maps that a warp on this map leads to. */
  neighbours: string[];
}

/**
 * Works out what a map needs from what its file says itself: its music, its
 * villagers and its warps. Tile sheets, props, enemies and items are not
 * included, because the map file does not name their assets.
 */
export function mapNeeds(map: MapJson): MapNeeds {
  const music = textProperty(map.properties, "music");
  const npcs = objectProperties(map, "npc", "id");
  return {
    assets: {
      ...(music && { music: `audio/music/${music}.ogg` }),
      npcSheets: npcs.map((id) => `npcs/${id}`),
    },
    neighbours: objectProperties(map, "warp", "target_map"),
  };
}

/**
 * The distinct values of a property over the map's objects of one type.
 * Objects without the property are left out; v1's tests reject such maps.
 */
function objectProperties(map: MapJson, type: string, name: string): string[] {
  const values = map.layers
    .filter((layer) => layer.name === "objects")
    .flatMap((layer) => layer.objects ?? [])
    .filter((object) => (object.type || object.class) === type)
    .map((object) => textProperty(object.properties, name))
    .filter((value) => value !== undefined);
  return [...new Set(values)];
}

/** The property's text, or undefined when it is absent, empty or no text. */
function textProperty(
  properties: TiledProperty[] | undefined,
  name: string,
): string | undefined {
  const value = properties?.find((property) => property.name === name)?.value;
  return typeof value === "string" && value !== "" ? value : undefined;
}
