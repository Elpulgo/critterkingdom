import { Vec } from "../../rules/geom/geom";
import type { GameMap } from "../../rules/world/tilemap";

/**
 * The types of ground tile that a house is drawn with, seen from above. Rooms
 * and caves have walls and doors of the same types, but only a house has a roof.
 */
const HOUSE_TILES: ReadonlySet<string> = new Set(["roof", "wall", "door"]);

/**
 * The cells of each house that the map draws with ground tiles: a group of house
 * tiles that touch along a side and have a roof among them. A group without a
 * roof is the walls of a room or a cave, and is not in the list.
 */
export function tileHouses(map: GameMap): Vec[][] {
  const houses: Vec[][] = [];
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
    if (group.some((cell) => tileType(map, "ground", cell) === "roof")) {
      houses.push(group);
    }
  }
  return houses;
}

/** The column and row of every cell of a map, row by row. */
export function cellsOf(map: GameMap): Vec[] {
  return Array.from(
    { length: map.cols * map.rows },
    (_, index) => new Vec(index % map.cols, Math.floor(index / map.cols)),
  );
}

/** The type of a cell's tile; "" when it has none or is outside the map. */
export function tileType(map: GameMap, layer: string, { x, y }: Vec): string {
  return map.tile(map.tileLayer(layer)?.at(x, y) ?? 0)?.type ?? "";
}
