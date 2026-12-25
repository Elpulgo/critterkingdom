import { Vec } from "../../rules/geom/geom";
import { toWorld, type WorldPoint } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { tileHouses, tileType } from "./houseTiles";

/** What a piece of the ground is drawn with; each has one flat colour. */
export type GroundMaterial =
  "grass" | "path" | "sand" | "floor" | "water" | "wall" | "cliff";

/**
 * How far the top of a wall of a room or a cave is above the ground plane, in
 * world units. This is a starting value for the check on the tablet.
 */
export const WALL_HEIGHT = 1;

/** The triangles of one ground material, in the axes of the 3D world. */
export interface TerrainMesh {
  /** Three numbers for every vertex. */
  readonly positions: readonly number[];
  /** Three numbers for every vertex: the way its face looks. */
  readonly normals: readonly number[];
  /** Three vertices for every triangle, anticlockwise seen from the front. */
  readonly indices: readonly number[];
}

/** The material for each type of ground tile. */
const MATERIAL_BY_TYPE: readonly (readonly [RegExp, GroundMaterial])[] = [
  [/^grass$/, "grass"],
  // Roof, wall and door are the floor under a house model. A door of a room or a
  // cave is flat too, but buildTerrain raises the walls there.
  [/^(path|roof|wall|door)$/, "path"],
  [/^sand$/, "sand"],
  [/^floor$/, "floor"],
  [/^water_/, "water"],
];

/**
 * The sides of a cell, anticlockwise seen from above: the way out of the cell,
 * and the corners where the side starts and ends, from the cell's top left.
 */
const SIDES = [
  { out: new Vec(0, 1), from: new Vec(0, 1), to: new Vec(1, 1) },
  { out: new Vec(1, 0), from: new Vec(1, 1), to: new Vec(1, 0) },
  { out: new Vec(0, -1), from: new Vec(1, 0), to: new Vec(0, 0) },
  { out: new Vec(-1, 0), from: new Vec(0, 0), to: new Vec(0, 1) },
];

const UP = toWorld(new Vec(0, 0), 1);

/**
 * The ground of a map, merged into one mesh for each material the map uses.
 * Every ground cell has a flat top at its height, and a cliff wall down to each
 * neighbour that is lower. An empty cell is a hole: it has no top and no walls,
 * and like the outside of the map it counts as height 0.
 *
 * The walls of rooms and caves, which are the wall tiles that belong to no house,
 * stand up as blocks of at least WALL_HEIGHT in a material of their own. The
 * map's heightAt does not know of that, because nothing walks on a wall.
 */
export function buildTerrain(
  map: GameMap,
): ReadonlyMap<GroundMaterial, TerrainMesh> {
  const meshes = new Map<GroundMaterial, MeshBuilder>();
  const meshOf = (material: GroundMaterial): MeshBuilder => {
    const mesh = meshes.get(material) ?? new MeshBuilder();
    meshes.set(material, mesh);
    return mesh;
  };
  const ground = map.tileLayer("ground");
  const isRoomWall = roomWalls(map);
  const groundHeight = groundHeights(map, isRoomWall);

  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (!ground?.at(col, row)) {
        continue;
      }
      const cell = new Vec(col, row);
      const height = groundHeight(cell);
      const wall = isRoomWall(cell);
      const top = wall ? "wall" : materialOf(tileType(map, "ground", cell));
      meshOf(top ?? "grass").addQuad(
        SIDES.map(({ from }) => toWorld(cell.add(from), height)),
        UP,
      );
      for (const { out, from, to } of SIDES) {
        const bottom = groundHeight(cell.add(out));
        if (bottom < height) {
          const start = cell.add(from);
          const end = cell.add(to);
          meshOf(wall ? "wall" : "cliff").addQuad(
            [
              toWorld(start, bottom),
              toWorld(end, bottom),
              toWorld(end, height),
              toWorld(start, height),
            ],
            toWorld(out),
          );
        }
      }
    }
  }
  return meshes;
}

/**
 * Tells how high the top of a cell is drawn, by its column and row: as buildTerrain
 * has it, with the walls of rooms and caves raised.
 */
export function groundHeights(
  map: GameMap,
  isRoomWall = roomWalls(map),
): (cell: Vec) => number {
  const ground = map.tileLayer("ground");
  return (cell) => {
    if (!ground?.at(cell.x, cell.y)) {
      return 0;
    }
    const height = map.heightAt(cell.x, cell.y);
    return isRoomWall(cell) ? Math.max(WALL_HEIGHT, height) : height;
  };
}

/** Tells whether a cell is the wall of a room or a cave, and not of a house. */
function roomWalls(map: GameMap): (cell: Vec) => boolean {
  const indexOf = ({ x, y }: Vec): number => y * map.cols + x;
  const inHouse = new Set(tileHouses(map).flat().map(indexOf));
  return (cell) =>
    tileType(map, "ground", cell) === "wall" && !inHouse.has(indexOf(cell));
}

/**
 * The material of the top of a ground tile of this type, or undefined when the
 * type has none; buildTerrain then draws grass. A wall of a room or a cave is
 * the exception: buildTerrain draws it as wall.
 */
export function materialOf(type: string): GroundMaterial | undefined {
  return MATERIAL_BY_TYPE.find(([pattern]) => pattern.test(type))?.[1];
}

class MeshBuilder implements TerrainMesh {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly indices: number[] = [];

  /** Adds a flat quad; its corners go anticlockwise seen from the front. */
  addQuad(corners: readonly WorldPoint[], normal: WorldPoint): void {
    const first = this.positions.length / 3;
    for (const corner of corners) {
      this.positions.push(corner.x, corner.y, corner.z);
      this.normals.push(normal.x, normal.y, normal.z);
    }
    this.indices.push(first, first + 1, first + 2);
    this.indices.push(first, first + 2, first + 3);
  }
}
