import type { Rect } from "../geom/geom";
import { areaOf, markerError } from "./markerObject";
import type { MapObject, ObjectLayer, Properties, Tile } from "./tilemap";

/** The object type of a prop that changes its picture when a quest is done. */
const QUEST_PROP = "quest_prop";

/** A thing that stands on the map, such as a tree or a table. */
export interface Prop {
  /** The id of the object in the map file. */
  readonly objectId: number;
  /** What the prop is, such as "tree"; "" when the map does not say. */
  readonly kind: string;
  readonly rect: Rect;
  /** The turn around the vertical axis, in degrees clockwise seen from above. */
  readonly rotation: number;
  /** How many times its usual size the prop is; above 0. */
  readonly scale: number;
  /** The model that shows the prop; "" to pick one by its kind. */
  readonly model: string;
  /** The quest that changes a quest_prop; "" on every other prop. */
  readonly quest: string;
  /** What a quest_prop shows until its quest is done; "" on every other prop. */
  readonly spriteBefore: string;
  /** What a quest_prop shows once its quest is done; "" on every other prop. */
  readonly spriteAfter: string;
}

/** An area of the map whose cells are raised. */
export interface HeightArea {
  readonly rect: Rect;
  /** How far the cells are above the ground plane, in world units. */
  readonly height: number;
}

/**
 * Reads the props of the props layer, in layer order; a map without the layer
 * has none. tile gives the tile of a global tile id. Throws, naming the object,
 * on a rotation that is not a finite number, a scale that is not a finite
 * number above 0 and a model that is not a text.
 */
export function readProps(
  layer: ObjectLayer | undefined,
  tile: (gid: number) => Tile | undefined,
): Prop[] {
  return (layer?.objects ?? []).map((object) => readProp(object, tile));
}

function readProp(
  object: MapObject,
  tile: (gid: number) => Tile | undefined,
): Prop {
  const { properties } = object;
  const owner = `props object ${object.id}`;
  const scale = finiteNumber(properties, "scale", owner) ?? 1;
  if (scale <= 0) {
    throw wrongProperty(properties, "scale", owner, "a number above 0");
  }
  if (properties.has("model") && typeof properties.raw("model") !== "string") {
    throw wrongProperty(properties, "model", owner, "a string");
  }
  // Only a quest_prop reads these: on another prop they mean nothing.
  const questText = (name: string) =>
    object.type === QUEST_PROP ? properties.text(name) : "";
  return {
    objectId: object.id,
    kind: tile(object.gid)?.type || object.type,
    rect: object.rect(),
    rotation: finiteNumber(properties, "rotation", owner) ?? 0,
    scale,
    model: properties.text("model"),
    quest: questText("quest"),
    spriteBefore: questText("sprite_before"),
    spriteAfter: questText("sprite_after"),
  };
}

/**
 * Reads a height_area. Throws, naming the object, when it has no area or no
 * height, or a height that is not a finite number.
 */
export function readHeightArea(object: MapObject): HeightArea {
  const rect = areaOf(object);
  const height = readHeight(
    object.properties,
    `objects object ${object.id}: ${object.type}`,
  );
  if (height === undefined) {
    throw markerError(object, "has no number property height");
  }
  return { rect, height };
}

/**
 * The height property of the tile or area that owner names, in world units;
 * undefined when it is absent. Throws when it is not a finite number.
 */
export function readHeight(
  properties: Properties,
  owner: string,
): number | undefined {
  return finiteNumber(properties, "height", owner);
}

/** A number property; undefined when it is absent. */
function finiteNumber(
  properties: Properties,
  name: string,
  owner: string,
): number | undefined {
  if (!properties.has(name)) {
    return undefined;
  }
  const value = properties.raw(name);
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw wrongProperty(properties, name, owner, "a finite number");
  }
  return value;
}

function wrongProperty(
  properties: Properties,
  name: string,
  owner: string,
  want: string,
): Error {
  const value = properties.raw(name);
  // JSON has no text for a number that is too large, such as 1e999.
  const got = typeof value === "number" ? `${value}` : JSON.stringify(value);
  return new Error(`${owner} property ${name} is ${got}; want ${want}`);
}
