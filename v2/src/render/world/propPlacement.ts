import { Rect, Vec } from "../../rules/geom/geom";
import { centreOf } from "../../rules/world/markerObject";
import type { Prop } from "../../rules/world/props";
import { toWorld, type WorldPoint } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { cellsOf, tileHouses, tileType } from "./houseTiles";

/** The models that a prop can be shown with. */
export const PROP_MODELS = [
  "tree",
  "big_tree",
  "big_tree_awake",
  "bush",
  "rock",
  "fence",
  "house",
  "tuft",
  "flower",
  "pot",
  "bed",
  "table",
  "shelf",
  "rug",
  "sign",
  "sunflower",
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
  /** The quest that changes the model once it is done; undefined for none. */
  readonly quest?: string;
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

/** Tells whether the quest with this id is done. */
export type QuestDone = (quest: string) => boolean;

/** The model for each kind of prop, and for each picture of a quest_prop. */
const MODEL_BY_NAME: readonly (readonly [RegExp, PropModel])[] = [
  [/^tree(_small)?$/, "tree"],
  [/^big_tree_awake$/, "big_tree_awake"],
  [/^big_tree/, "big_tree"],
  [/^(bush$|berry_bush_)/, "bush"],
  [/^rock(_small)?$/, "rock"],
  [/^fence(_|$)/, "fence"],
  [/^house$/, "house"],
  [/^tuft$/, "tuft"],
  [/^flower$/, "flower"],
  [/^bed$/, "bed"],
  [/^table$/, "table"],
  [/^shelf$/, "shelf"],
  [/^rug$/, "rug"],
  [/^sign$/, "sign"],
];

/** The types of decor tile that stand up from the ground, as a model. */
const DECOR_MODELS: ReadonlyMap<string, PropModel> = new Map([
  ["tree", "tree"],
  ["tuft", "tuft"],
  ["flower", "flower"],
  ["rock", "rock"],
]);

/**
 * Where every prop of a map stands, those that the map draws with tiles too. A
 * quest_prop has the model of its sprite_after once its quest is done, and that
 * of its sprite_before until then. When either has no model, unknown names it,
 * whichever is shown now.
 */
export function placeProps(
  map: GameMap,
  done: QuestDone = () => false,
): PlacedProps {
  const placements: PropPlacement[] = [];
  const unknown = new Set<string>();
  for (const prop of map.props) {
    const { rect, scale, rotation, quest, spriteBefore, spriteAfter } = prop;
    const changed = quest !== "" && done(quest);
    const model = modelOf(prop, changed ? spriteAfter : spriteBefore);
    if (model) {
      placements.push({
        ...place(map, model, rect, scale, rotation),
        ...(quest && { quest }),
      });
    }
    if (!modelOf(prop, spriteBefore)) {
      unknown.add(prop.model || spriteBefore || prop.kind);
    }
    if (spriteAfter && !modelOf(prop, spriteAfter)) {
      unknown.add(prop.model || spriteAfter);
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

/**
 * Where the sunflower of every checkpoint stands: on the middle of the bottom
 * edge of its area. It has the height of the cell above that edge, because the
 * one below it is outside the area.
 */
export function placeSunflowers(map: GameMap): PropPlacement[] {
  return map.checkpoints.map((area) => {
    const foot = new Vec(centreOf(area).x, area.max.y);
    const height = map.heightAt(Math.floor(foot.x), Math.ceil(foot.y) - 1);
    return {
      model: "sunflower",
      position: toWorld(foot, height),
      rotationY: 0,
      scale: { x: 1, y: 1, z: 1 },
    };
  });
}

/** The model a prop asks for, else the one for its kind or for this picture. */
function modelOf(prop: Prop, sprite: string): PropModel | undefined {
  return prop.model
    ? PROP_MODELS.find((model) => model === prop.model)
    : (modelNamed(prop.kind) ?? modelNamed(sprite));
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

/** One house, over the rectangle around its tiles, for each house of tiles. */
function placeTileHouses(map: GameMap): PropPlacement[] {
  return tileHouses(map).map((cells) => {
    const cols = cells.map(({ x }) => x);
    const rows = cells.map(({ y }) => y);
    const first = new Vec(Math.min(...cols), Math.min(...rows));
    const last = new Vec(Math.max(...cols), Math.max(...rows));
    return place(map, "house", cellRect(first, last));
  });
}

/** The rectangle from one cell to another, both included. */
function cellRect(first: Vec, last: Vec): Rect {
  return new Rect(first, last.add(new Vec(1, 1)));
}
