import { Vec } from "../../rules/geom/geom";
import { toWorld, type WorldPoint } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";

/** What a piece of the ground is drawn with; each has one flat colour. */
export type GroundMaterial =
  "grass" | "path" | "sand" | "floor" | "water" | "cliff";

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
  // Roof, wall and door are the floor under a house model. The walls of a room
  // or a cave, which get no model, are drawn flat.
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
  const groundHeight = (col: number, row: number): number =>
    ground?.at(col, row) ? map.heightAt(col, row) : 0;

  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const gid = ground?.at(col, row);
      if (!gid) {
        continue;
      }
      const cell = new Vec(col, row);
      const height = groundHeight(col, row);
      meshOf(materialOf(map.tile(gid)?.type ?? "") ?? "grass").addQuad(
        SIDES.map(({ from }) => toWorld(cell.add(from), height)),
        UP,
      );
      for (const { out, from, to } of SIDES) {
        const bottom = groundHeight(col + out.x, row + out.y);
        if (bottom < height) {
          const start = cell.add(from);
          const end = cell.add(to);
          meshOf("cliff").addQuad(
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
 * The material of the top of a ground tile of this type, or undefined when the
 * type has none; buildTerrain then draws grass.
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
