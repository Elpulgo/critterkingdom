import { Fields, kindOf } from "../content/fields";
import { Rect, Vec } from "../geom/geom";
import { buildCollisionGrid, cellRange, type Grid } from "./collision";
import {
  type BossMarker,
  type EnemyMarker,
  type ItemSpawn,
  type Markers,
  type NpcSpawn,
  readMarkers,
  type Spawn,
  type SpawnZone,
  type Warp,
} from "./markers";
import { type HeightArea, type Prop, readHeight, readProps } from "./props";
import type { PuzzlePiece } from "./puzzle";
import type { Gate, Room, WallSlot } from "./rooms";

/**
 * The size in Tiled pixels of the tiles every map is drawn with. One tile is
 * one world unit, so positions and sizes in a map file are divided by it.
 */
export const TILED_TILE_SIZE = 128;

/** The largest global tile id a map file can hold: 32 bits, flips included. */
const MAX_GID = 0xffffffff;

/**
 * The bits of a global tile id that name the tile. The top four say how the
 * tile is flipped or turned, which the map model leaves out.
 */
const GID_MASK = 0x0fffffff;

/** The kinds of Tiled layer that each layer name may have. */
const LAYER_TYPES: ReadonlyMap<string, readonly string[]> = new Map([
  ["ground", ["tilelayer"]],
  ["decor", ["tilelayer"]],
  ["above", ["tilelayer"]],
  ["props", ["objectgroup"]],
  ["objects", ["objectgroup"]],
  ["collision", ["tilelayer", "objectgroup"]],
]);

/** The custom properties set in Tiled on a map, layer, object or tile. */
export class Properties {
  private readonly values: ReadonlyMap<string, unknown>;

  constructor(values: Iterable<readonly [string, unknown]> = []) {
    this.values = new Map(values);
  }

  /** Whether the property is set, to a value of any type. */
  has(name: string): boolean {
    return this.values.has(name);
  }

  /** The value as it is in the file; undefined when the property is absent. */
  raw(name: string): unknown {
    return this.values.get(name);
  }

  /** The text of a property, or "" when it is absent or not a text. */
  text(name: string): string {
    const value = this.raw(name);
    return typeof value === "string" ? value : "";
  }

  /** The number of a property, or 0 when it is absent or not a number. */
  number(name: string): number {
    const value = this.raw(name);
    return typeof value === "number" ? value : 0;
  }

  /** The boolean of a property, or false when it is absent or not a boolean. */
  flag(name: string): boolean {
    return this.raw(name) === true;
  }
}

/** One step of a tile's animation. */
export interface Frame {
  /** The tile to show, by its id within the tileset. */
  readonly tileId: number;
  readonly durationMs: number;
}

/** What a tileset says about one of its tiles. */
export interface Tile {
  /** What the tile shows, such as "grass"; "" when the tileset does not say. */
  readonly type: string;
  readonly properties: Properties;
  /** Empty when the tile stands still. */
  readonly animation: readonly Frame[];
  /**
   * How far the top of a cell with the tile is above the ground plane, in world
   * units; undefined when the tileset does not say.
   */
  readonly height?: number;
}

/** A tile that its tileset says nothing about. */
const PLAIN_TILE: Tile = {
  type: "",
  properties: new Properties(),
  animation: [],
};

/** A tileset embedded in the map. */
export interface Tileset {
  /** The global id of the tileset's first tile. */
  readonly firstGid: number;
  readonly name: string;
  readonly tileCount: number;
  /** The tiles the tileset says something about, by id within the tileset. */
  readonly tiles: ReadonlyMap<number, Tile>;
}

/** A grid of tiles that covers the whole map. */
export class TileLayer {
  readonly name: string;
  readonly cols: number;
  readonly rows: number;
  /** The global tile id of every cell, row by row; 0 is an empty cell. */
  readonly gids: readonly number[];
  readonly properties: Properties;

  constructor(values: Omit<TileLayer, "at">) {
    this.name = values.name;
    this.cols = values.cols;
    this.rows = values.rows;
    this.gids = values.gids;
    this.properties = values.properties;
  }

  /** The global tile id of a cell; 0 when it is empty or outside the layer. */
  at(col: number, row: number): number {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
      return 0;
    }
    return this.gids[row * this.cols + col];
  }
}

/** A rectangle, point or tile placed on an object layer, in world units. */
export class MapObject {
  /** Unique within the map. */
  readonly id: number;
  readonly name: string;
  /** What the object is, such as "warp"; "" when the map does not say. */
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The global tile id of a tile object; 0 on every other object. */
  readonly gid: number;
  readonly point: boolean;
  readonly properties: Properties;

  constructor(values: Omit<MapObject, "rect">) {
    this.id = values.id;
    this.name = values.name;
    this.type = values.type;
    this.x = values.x;
    this.y = values.y;
    this.w = values.w;
    this.h = values.h;
    this.gid = values.gid;
    this.point = values.point;
    this.properties = values.properties;
  }

  /**
   * The area the object covers. Tiled places a tile object by its bottom left
   * corner and every other object by its top left corner.
   */
  rect(): Rect {
    const top = this.gid === 0 ? this.y : this.y - this.h;
    return new Rect(
      new Vec(this.x, top),
      new Vec(this.x + this.w, top + this.h),
    );
  }
}

/** A named list of the objects placed on the map. */
export interface ObjectLayer {
  readonly name: string;
  readonly objects: readonly MapObject[];
  readonly properties: Properties;
}

/** What a GameMap is made of. */
interface MapParts {
  readonly cols: number;
  readonly rows: number;
  readonly properties: Properties;
  readonly tilesets: readonly Tileset[];
  readonly tileLayers: ReadonlyMap<string, TileLayer>;
  readonly objectLayers: ReadonlyMap<string, ObjectLayer>;
  readonly markers: Markers;
}

/**
 * A map as the game's rules see it: a floor plan in world units, where one
 * tile is one unit, x grows to the right and y grows down the map.
 */
export class GameMap {
  readonly cols: number;
  readonly rows: number;
  /** The width and height of a cell in world units. */
  readonly tileSize = 1;
  readonly properties: Properties;
  /** The track to play on the map; "" for none. */
  readonly music: string;
  /** The kind of land the map shows; "" when the map does not say. */
  readonly biome: string;
  /** Whether the map is dark; false when the map does not say. */
  readonly dark: boolean;
  /** In the order of their first global tile id. */
  readonly tilesets: readonly Tileset[];
  /**
   * The cells that the map's collision layer makes solid. Clone it before
   * changing it during play.
   */
  readonly collision: Grid;
  /** Where the critter can arrive, in layer order. */
  readonly spawns: readonly Spawn[];
  /** The ways to other maps, in layer order. */
  readonly warps: readonly Warp[];
  /** Where wild critters appear, in layer order. */
  readonly spawnZones: readonly SpawnZone[];
  /** The villagers, in layer order. */
  readonly npcs: readonly NpcSpawn[];
  /** The enemies, in layer order. */
  readonly enemies: readonly EnemyMarker[];
  /** The bosses, in layer order. */
  readonly bosses: readonly BossMarker[];
  /** The items lying on the map, in layer order. */
  readonly items: readonly ItemSpawn[];
  /** The rooms, each with its doors, in layer order. */
  readonly rooms: readonly Room[];
  /** The sunflowers where the critter wakes after a nap, in layer order. */
  readonly checkpoints: readonly Rect[];
  /** The areas that block the way until they are opened, in layer order. */
  readonly gates: readonly Gate[];
  /** The places on walls where a sticker can hang, in layer order. */
  readonly wallSlots: readonly WallSlot[];
  /** The puzzle pieces, brambles and shallow water, in layer order. */
  readonly puzzles: readonly PuzzlePiece[];
  /** The things that stand on the map, in layer order. */
  readonly props: readonly Prop[];
  private readonly heightAreas: readonly HeightArea[];
  private readonly tileLayers: ReadonlyMap<string, TileLayer>;
  private readonly objectLayers: ReadonlyMap<string, ObjectLayer>;

  /**
   * Throws when music, biome or dark is set to a value of the wrong type, or
   * readProps rejects a prop.
   */
  constructor(parts: MapParts) {
    this.cols = parts.cols;
    this.rows = parts.rows;
    this.properties = parts.properties;
    this.music = textOf(parts.properties, "music");
    this.biome = textOf(parts.properties, "biome");
    this.dark = flagOf(parts.properties, "dark");
    this.tilesets = parts.tilesets;
    this.tileLayers = parts.tileLayers;
    this.objectLayers = parts.objectLayers;
    this.collision = buildCollisionGrid(this);
    this.spawns = parts.markers.spawns;
    this.warps = parts.markers.warps;
    this.spawnZones = parts.markers.spawnZones;
    this.npcs = parts.markers.npcs;
    this.enemies = parts.markers.enemies;
    this.bosses = parts.markers.bosses;
    this.items = parts.markers.items;
    this.rooms = parts.markers.rooms;
    this.checkpoints = parts.markers.checkpoints;
    this.gates = parts.markers.gates;
    this.wallSlots = parts.markers.wallSlots;
    this.puzzles = parts.markers.puzzles;
    this.heightAreas = parts.markers.heightAreas;
    this.props = readProps(this.objectLayer("props"), (gid) => this.tile(gid));
  }

  /** The tile layer with this name, or undefined when the map has none. */
  tileLayer(name: string): TileLayer | undefined {
    return this.tileLayers.get(name);
  }

  /** The object layer with this name, or undefined when the map has none. */
  objectLayer(name: string): ObjectLayer | undefined {
    return this.objectLayers.get(name);
  }

  /**
   * The tile with this global id, whose flip bits are ignored. Undefined when
   * the id is 0 or belongs to no tileset.
   */
  tile(gid: number): Tile | undefined {
    const id = withoutFlips(gid);
    const tileset = tilesetOf(this.tilesets, id);
    return tileset && (tileset.tiles.get(id - tileset.firstGid) ?? PLAIN_TILE);
  }

  /** The place of the spawn with this name, or undefined when there is none. */
  spawn(name: string): Vec | undefined {
    return this.spawns.find((spawn) => spawn.name === name)?.pos;
  }

  /** The place of the map's first spawn, or undefined when it has none. */
  defaultSpawn(): Vec | undefined {
    return this.spawns.at(0)?.pos;
  }

  /**
   * The first warp whose area holds pos, or undefined when none does. The left
   * and top edges of an area are inside it and the right and bottom edges are
   * not, so two warps side by side never both hold a point.
   */
  warpAt(pos: Vec): Warp | undefined {
    return this.warps.find(
      ({ rect }) =>
        pos.x >= rect.min.x &&
        pos.x < rect.max.x &&
        pos.y >= rect.min.y &&
        pos.y < rect.max.y,
    );
  }

  /**
   * How far the top of a cell is above the ground plane, in world units: the
   * largest height among the cell's tiles in every tile layer and the height
   * areas that overlap the cell with positive area. 0 when none of them sets a
   * height, and for a cell outside the map.
   */
  heightAt(col: number, row: number): number {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
      return 0;
    }
    const heights: number[] = [];
    for (const layer of this.tileLayers.values()) {
      const height = this.tile(layer.at(col, row))?.height;
      if (height !== undefined) {
        heights.push(height);
      }
    }
    for (const { rect, height } of this.heightAreas) {
      const { minCol, minRow, maxCol, maxRow } = cellRange(rect);
      if (col >= minCol && col <= maxCol && row >= minRow && row <= maxRow) {
        heights.push(height);
      }
    }
    return heights.length > 0 ? Math.max(...heights) : 0;
  }
}

/**
 * Reads a map from a parsed Tiled map file (.tmj). Throws, naming the tileset,
 * layer or object, on a map that is not orthogonal, is infinite, has no size or
 * has tiles of another size than TILED_TILE_SIZE; a tileset that is external or
 * has no first id or tiles; a layer whose name or type the game does not use or
 * that is there twice, holds encoded data or has another size than the map; a
 * tile id that is in no tileset; a field of the wrong JSON type, the properties
 * music, biome and dark included; a tile height that is not a finite number;
 * and a marker that readMarkers or a prop that readProps rejects.
 */
export function parseMap(json: unknown): GameMap {
  const fields = new Fields(json, "map");
  const orientation = fields.text("orientation");
  if (orientation !== "orthogonal") {
    throw new Error(
      `unsupported map orientation "${orientation}": want orthogonal`,
    );
  }
  if (fields.flag("infinite")) {
    throw new Error("infinite maps are not supported");
  }
  const tileWidth = fields.wholeNumber("tilewidth");
  const tileHeight = fields.wholeNumber("tileheight");
  if (tileWidth !== TILED_TILE_SIZE || tileHeight !== TILED_TILE_SIZE) {
    throw new Error(
      `unsupported tile size ${tileWidth}x${tileHeight}: want ${TILED_TILE_SIZE}x${TILED_TILE_SIZE}`,
    );
  }
  const cols = fields.wholeNumber("width");
  const rows = fields.wholeNumber("height");
  if (cols <= 0 || rows <= 0) {
    throw new Error(`invalid map dimensions ${cols}x${rows}`);
  }

  const tilesets = fields
    .list("tilesets")
    .map(parseTileset)
    .sort((a, b) => a.firstGid - b.firstGid);
  const tileLayers = new Map<string, TileLayer>();
  const objectLayers = new Map<string, ObjectLayer>();
  for (const [index, layerJson] of fields.list("layers").entries()) {
    const name = new Fields(layerJson, `layer ${index}`).text("name");
    const layer = new Fields(layerJson, `layer "${name}"`);
    const type = layer.text("type");
    if (!LAYER_TYPES.get(name)?.includes(type)) {
      throw new Error(`layer "${name}" of type "${type}" is not allowed`);
    }
    if (tileLayers.has(name) || objectLayers.has(name)) {
      throw new Error(`duplicate layer "${name}"`);
    }
    if (type === "tilelayer") {
      tileLayers.set(name, parseTileLayer(layer, name, cols, rows, tilesets));
    } else {
      objectLayers.set(name, parseObjectLayer(layer, name, tilesets));
    }
  }

  return new GameMap({
    cols,
    rows,
    properties: parseProperties(fields, "map"),
    tilesets,
    tileLayers,
    objectLayers,
    markers: readMarkers(objectLayers.get("objects"), cols, rows),
  });
}

function parseTileset(json: unknown, index: number): Tileset {
  const name = new Fields(json, `tileset ${index}`).text("name");
  const owner = `tileset "${name}"`;
  const fields = new Fields(json, owner);
  const source = fields.text("source");
  if (source) {
    throw new Error(
      `${owner} is external (${source}): turn on Embed Tilesets when exporting`,
    );
  }
  const firstGid = fields.wholeNumber("firstgid");
  const tileCount = fields.wholeNumber("tilecount");
  if (firstGid <= 0 || firstGid > MAX_GID || tileCount <= 0) {
    throw new Error(
      `${owner} has invalid firstgid ${firstGid} or tilecount ${tileCount}`,
    );
  }
  const tiles = fields
    .objects("tiles")
    .map((tile): [number, Tile] => parseTile(tile, owner));
  return { firstGid, name, tileCount, tiles: new Map(tiles) };
}

/** The tile with its id within the tileset. */
function parseTile(fields: Fields, tilesetOwner: string): [number, Tile] {
  const id = fields.wholeNumber("id");
  const owner = `${tilesetOwner} tile ${id}`;
  const properties = parseProperties(fields, owner);
  return [
    id,
    {
      type: typeOf(fields),
      properties,
      animation: fields.objects("animation").map((frame) => ({
        tileId: frame.wholeNumber("tileid"),
        durationMs: frame.wholeNumber("duration"),
      })),
      height: readHeight(properties, owner),
    },
  ];
}

function parseTileLayer(
  fields: Fields,
  name: string,
  mapCols: number,
  mapRows: number,
  tilesets: readonly Tileset[],
): TileLayer {
  const encoding = fields.text("encoding");
  const compression = fields.text("compression");
  if (encoding || compression) {
    throw new Error(
      `layer "${name}" uses encoding "${encoding}" / compression "${compression}": use CSV (plain JSON array)`,
    );
  }
  const data = fields.list("data");
  const cols = fields.wholeNumber("width");
  const rows = fields.wholeNumber("height");
  if (cols !== mapCols || rows !== mapRows || data.length !== cols * rows) {
    throw new Error(
      `layer "${name}" has ${data.length} gids for ${cols}x${rows} (map is ${mapCols}x${mapRows})`,
    );
  }
  const gids = data.map((gid, cell) =>
    parseGid(gid, `layer "${name}" cell ${cell}`, tilesets),
  );
  const properties = parseProperties(fields, `layer "${name}"`);
  return new TileLayer({ name, cols, rows, gids, properties });
}

function parseObjectLayer(
  fields: Fields,
  name: string,
  tilesets: readonly Tileset[],
): ObjectLayer {
  const objects = fields.objects("objects").map((object) => {
    const id = object.wholeNumber("id");
    const owner = `layer "${name}" object ${id}`;
    return new MapObject({
      id,
      name: object.text("name"),
      type: typeOf(object),
      x: object.number("x") / TILED_TILE_SIZE,
      y: object.number("y") / TILED_TILE_SIZE,
      w: object.number("width") / TILED_TILE_SIZE,
      h: object.number("height") / TILED_TILE_SIZE,
      gid: parseGid(object.number("gid"), owner, tilesets),
      point: object.flag("point"),
      properties: parseProperties(object, owner),
    });
  });
  const properties = parseProperties(fields, `layer "${name}"`);
  return { name, objects, properties };
}

/** Tiled writes the type of a tile or object as type or, in 1.9, as class. */
function typeOf(fields: Fields): string {
  const type = fields.text("type");
  const className = fields.text("class");
  return type || className;
}

/**
 * Reads the custom properties of the map, layer, object or tile that owner
 * names. A property may hold a value of any type; the code that uses it checks that.
 */
function parseProperties(fields: Fields, owner: string): Properties {
  return new Properties(
    fields.list("properties").map((json, index) => {
      const name = new Fields(json, `${owner} property ${index}`).text("name");
      return [name, (json as { value?: unknown }).value ?? null] as const;
    }),
  );
}

/** Reads a global tile id and clears its flip bits; 0 stands for no tile. */
function parseGid(
  json: unknown,
  owner: string,
  tilesets: readonly Tileset[],
): number {
  if (
    typeof json !== "number" ||
    !Number.isInteger(json) ||
    json < 0 ||
    json > MAX_GID
  ) {
    const got = typeof json === "number" ? json : kindOf(json);
    throw new Error(`${owner}: gid is ${got}, want a global tile id`);
  }
  const gid = withoutFlips(json);
  if (gid !== 0 && !tilesetOf(tilesets, gid)) {
    throw new Error(`${owner} has gid ${gid} not in any tileset`);
  }
  return gid;
}

function withoutFlips(gid: number): number {
  return gid & GID_MASK;
}

/**
 * The tileset that holds a global tile id without flip bits, if any does. An id
 * belongs to the tileset with the largest first id up to it, and to none when
 * that tileset has too few tiles.
 */
function tilesetOf(
  tilesets: readonly Tileset[],
  gid: number,
): Tileset | undefined {
  let owner: Tileset | undefined;
  for (const tileset of tilesets) {
    if (
      tileset.firstGid <= gid &&
      (!owner || tileset.firstGid > owner.firstGid)
    ) {
      owner = tileset;
    }
  }
  return owner && gid < owner.firstGid + owner.tileCount ? owner : undefined;
}

/** A map property that must be a text; "" when it is absent. */
function textOf(properties: Properties, name: string): string {
  if (properties.has(name) && typeof properties.raw(name) !== "string") {
    throw wrongMapProperty(properties, name, "a string");
  }
  return properties.text(name);
}

/** A map property that must be a boolean; false when it is absent. */
function flagOf(properties: Properties, name: string): boolean {
  if (properties.has(name) && typeof properties.raw(name) !== "boolean") {
    throw wrongMapProperty(properties, name, "a boolean");
  }
  return properties.flag(name);
}

function wrongMapProperty(
  properties: Properties,
  name: string,
  want: string,
): Error {
  const value = properties.raw(name);
  return new Error(
    `map property "${name}" is ${kindOf(value)} (${JSON.stringify(value)}); want ${want}`,
  );
}
