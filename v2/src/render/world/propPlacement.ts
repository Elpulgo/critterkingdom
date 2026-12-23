import { Rect, Vec } from "../../rules/geom/geom";
import { centreOf } from "../../rules/world/markerObject";
import type { Prop } from "../../rules/world/props";
import { toWorld, type WorldPoint } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";

/** The models that a prop can be shown with. */
export const PROP_MODELS = [
  "tree",
  "big_tree",
  "bush",
  "rock",
  "fence",
  "house",
  "tuft",
  "flower",
  "pot",
] as const;

export type PropModel = (typeof PROP_MODELS)[number];

/** Where and how one model stands in the 3D world. */
export interface PropPlacement {
  readonly model: PropModel;
  /** The middle of the model's base. */
  readonly position: WorldPoint;
  /** The turn around the vertical axis in radians, as three.js counts it. */
  readonly rotationY: number;
  /**
   * How many times its own size the model is along each of its axes. The house
   * model has a base of 1 by 1, so its x and z are the width and depth to cover.
   */
  readonly scale: WorldPoint;
}

/** Where a pot of the map stands until it is lifted. */
export interface PotPlacement extends PropPlacement {
  /** The id of the pot in the map file. */
  readonly objectId: number;
}

export interface PlacedProps {
  /** The props layer first, then the decor tiles, then the houses of tiles. */
  readonly placements: readonly PropPlacement[];
  /** What the props without a model are called, each name once. */
  readonly unknown: readonly string[];
}

/** The model for each kind of prop, and for each picture of a quest_prop. */
const MODEL_BY_NAME: readonly (readonly [RegExp, PropModel])[] = [
  [/^tree(_small)?$/, "tree"],
  [/^big_tree/, "big_tree"],
  [/^(bush$|berry_bush_)/, "bush"],
  [/^rock(_small)?$/, "rock"],
  [/^fence(_|$)/, "fence"],
  [/^house$/, "house"],
  [/^tuft$/, "tuft"],
  [/^flower$/, "flower"],
];

/** The types of decor tile that stand up from the ground, as a model. */
const DECOR_MODELS: ReadonlyMap<string, PropModel> = new Map([
  ["tree", "tree"],
  ["tuft", "tuft"],
  ["flower", "flower"],
]);

/**
 * The types of ground tile that a house is drawn with, seen from above. Rooms
 * and caves have walls and doors of the same types, but only a house has a roof.
 */
const HOUSE_TILES: ReadonlySet<string> = new Set(["roof", "wall", "door"]);

/** Where every prop of a map stands, those that the map draws with tiles too. */
export function placeProps(map: GameMap): PlacedProps {
  const placements: PropPlacement[] = [];
  const unknown = new Set<string>();
  for (const prop of map.props) {
    const model = modelOf(prop);
    if (model) {
      placements.push(place(map, model, prop.rect, prop.scale, prop.rotation));
    } else {
      unknown.add(prop.model || prop.spriteBefore || prop.kind);
    }
  }
  placements.push(...placeDecor(map), ...placeTileHouses(map));
  return { placements, unknown: [...unknown] };
}

/** Where every pot of a map stands: in the middle of its cell. */
export function placePots(map: GameMap): PotPlacement[] {
  return map.puzzles
    .filter(({ kind }) => kind === "pot")
    .map(({ objectId, min }) => {
      const cell = new Vec(min.col, min.row);
      return { objectId, ...place(map, "pot", cellRect(cell, cell)) };
    });
}

/** The model a prop asks for, else the one for its kind or first picture. */
function modelOf(prop: Prop): PropModel | undefined {
  return prop.model
    ? PROP_MODELS.find((model) => model === prop.model)
    : (modelNamed(prop.kind) ?? modelNamed(prop.spriteBefore));
}

function modelNamed(name: string): PropModel | undefined {
  return MODEL_BY_NAME.find(([pattern]) => pattern.test(name))?.[1];
}

/**
 * Stands a model in the middle of a rectangle on the floor plan, on top of the
 * cell there. Only a house is stretched to fill the rectangle. The rotation is
 * in degrees clockwise seen from above; three.js turns the other way.
 */
function place(
  map: GameMap,
  model: PropModel,
  rect: Rect,
  scale = 1,
  rotation = 0,
): PropPlacement {
  const centre = centreOf(rect);
  const height = map.heightAt(Math.floor(centre.x), Math.floor(centre.y));
  const base = model === "house" ? rect.max.sub(rect.min) : new Vec(1, 1);
  return {
    model,
    position: toWorld(centre, height),
    rotationY: (-rotation * Math.PI) / 180,
    scale: toWorld(base.scale(scale), scale),
  };
}

function placeDecor(map: GameMap): PropPlacement[] {
  return cellsOf(map).flatMap((cell) => {
    const model = DECOR_MODELS.get(tileType(map, "decor", cell));
    return model ? [place(map, model, cellRect(cell, cell))] : [];
  });
}

/**
 * One house for each group of house tiles that touch along a side and have a
 * roof among them. A group without a roof is the walls of a room or a cave.
 */
function placeTileHouses(map: GameMap): PropPlacement[] {
  const houses: PropPlacement[] = [];
  const seen = new Set<number>();
  /** Whether a cell is a house tile that no group has yet; it has one now. */
  const claim = (cell: Vec): boolean => {
    // The type is "" outside the map, so an index never stands for two cells.
    const index = cell.y * map.cols + cell.x;
    if (!HOUSE_TILES.has(tileType(map, "ground", cell)) || seen.has(index)) {
      return false;
    }
    seen.add(index);
    return true;
  };
  for (const start of cellsOf(map)) {
    if (!claim(start)) {
      continue;
    }
    // The list grows while the loop walks it, until the group is complete.
    const group = [start];
    for (const cell of group) {
      group.push(
        ...[new Vec(1, 0), new Vec(-1, 0), new Vec(0, 1), new Vec(0, -1)]
          .map((step) => cell.add(step))
          .filter(claim),
      );
    }
    if (!group.some((cell) => tileType(map, "ground", cell) === "roof")) {
      continue;
    }
    const cols = group.map(({ x }) => x);
    const rows = group.map(({ y }) => y);
    const first = new Vec(Math.min(...cols), Math.min(...rows));
    const last = new Vec(Math.max(...cols), Math.max(...rows));
    houses.push(place(map, "house", cellRect(first, last)));
  }
  return houses;
}

/** The column and row of every cell of a map, row by row. */
function cellsOf(map: GameMap): Vec[] {
  return Array.from(
    { length: map.cols * map.rows },
    (_, index) => new Vec(index % map.cols, Math.floor(index / map.cols)),
  );
}

/** The type of a cell's tile; "" when it has none or is outside the map. */
function tileType(map: GameMap, layer: string, { x, y }: Vec): string {
  return map.tile(map.tileLayer(layer)?.at(x, y) ?? 0)?.type ?? "";
}

/** The rectangle from one cell to another, both included. */
function cellRect(first: Vec, last: Vec): Rect {
  return new Rect(first, last.add(new Vec(1, 1)));
}
