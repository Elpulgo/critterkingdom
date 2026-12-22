import { cellRange } from "./collision";
import { areaOf, centreOf, markerError, requiredText } from "./markerObject";
import type { MapObject } from "./tilemap";

/** What a puzzle piece can be: the types its object may have in the map file. */
const PIECE_KINDS = [
  "push_block",
  "flower_switch",
  "mushroom",
  "painting",
  "step_tile",
  "pot",
  "door",
  "bramble",
  "shallow_water",
] as const;

/**
 * What a puzzle piece is. The critter pushes a "push_block" one cell at a time,
 * and a block presses the "flower_switch" it stands on. A "mushroom" is lit and
 * a "step_tile" is stepped on in the order of its puzzle; a "painting" shows the
 * colours of its puzzle's mushrooms in that order. A "pot" is lifted and may
 * hide something. A "door" closes its cells until its puzzle is solved or a key
 * opens it, a "bramble" until it is cut, and "shallow_water" until the critter
 * can wade.
 */
export type PieceKind = (typeof PIECE_KINDS)[number];

/** The kinds that block movement while the piece stands. */
const SOLID_KINDS: ReadonlySet<PieceKind> = new Set([
  "push_block",
  "mushroom",
  "pot",
  "door",
  "bramble",
  "shallow_water",
]);

/** The kinds that solve a puzzle. */
const SOLVING_KINDS: ReadonlySet<PieceKind> = new Set([
  "flower_switch",
  "mushroom",
  "step_tile",
]);

/** The colours a mushroom may have. */
const MUSHROOM_COLOURS: ReadonlySet<string> = new Set([
  "red",
  "blue",
  "yellow",
  "green",
  "purple",
]);

/** A cell of a map, by its column and row. */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** A piece of a puzzle, or an obstacle that works like one. */
export interface PuzzlePiece {
  /** The id of the object in the map file. */
  readonly objectId: number;
  readonly kind: PieceKind;
  /** The first cell the piece occupies. */
  readonly min: Cell;
  /**
   * The last cell the piece occupies, itself included. Only a door and shallow
   * water can occupy more than one cell.
   */
  readonly max: Cell;
  /** The puzzle the piece belongs to; "" for none. */
  readonly puzzle: string;
  /** The place, from 1, of a mushroom or step tile in its puzzle; 0 on others. */
  readonly order: number;
  /** The colour of a mushroom, such as "red"; "" on others. */
  readonly colour: string;
  /** What a pot hides: "heart", the id of an item, or "" for nothing. */
  readonly holds: string;
  /** Whether the piece is a door that a key opens. */
  readonly key: boolean;
}

/** Whether an object of this type is a puzzle piece. */
export function isPieceKind(type: string): type is PieceKind {
  return (PIECE_KINDS as readonly string[]).includes(type);
}

/** Whether a piece of this kind blocks movement while it stands. */
export function isSolidPiece(kind: PieceKind): boolean {
  return SOLID_KINDS.has(kind);
}

/**
 * Reads a puzzle piece of a map of cols x rows cells. Throws, naming the
 * object, on a door or shallow water without an area; a piece outside the map;
 * a switch, mushroom, painting or step tile without a puzzle; a mushroom or
 * step tile whose order is not a whole number of at least 1; a mushroom of an
 * unknown colour; and a door with both or neither of a key and a puzzle. The
 * rules between pieces are checked by checkPuzzles.
 */
export function readPiece(
  object: MapObject,
  kind: PieceKind,
  cols: number,
  rows: number,
): PuzzlePiece {
  const { min, max } = cellsOf(object, kind);
  if (min.col < 0 || min.row < 0 || max.col >= cols || max.row >= rows) {
    throw markerError(
      object,
      `covers cells (${min.col},${min.row})..(${max.col},${max.row}); want it inside the map's ${cols}x${rows} cells`,
    );
  }
  const { properties } = object;
  const needsPuzzle = SOLVING_KINDS.has(kind) || kind === "painting";
  const puzzle = needsPuzzle
    ? requiredText(object, "puzzle")
    : properties.text("puzzle");
  const key = kind === "door" && properties.flag("key");
  if (kind === "door" && key === (puzzle !== "")) {
    throw markerError(
      object,
      "needs exactly one of bool property key = true or string property puzzle",
    );
  }
  return {
    objectId: object.id,
    kind,
    min,
    max,
    puzzle,
    order: hasOrder(kind) ? readOrder(object) : 0,
    colour: kind === "mushroom" ? readColour(object) : "",
    holds: kind === "pot" ? properties.text("holds") : "",
    key,
  };
}

/**
 * Checks the rules between the puzzle pieces of a map. Throws, naming the
 * object, on a puzzle that mixes switches, mushrooms and step tiles; an order
 * that repeats or skips a number in its puzzle; a mushroom colour used twice in
 * one puzzle; a push block whose puzzle has no switch; a painting whose puzzle
 * has no mushroom; a door whose puzzle nothing solves; and two solid pieces on
 * one cell.
 */
export function checkPuzzles(pieces: readonly PuzzlePiece[]): void {
  const solvers = solversByPuzzle(pieces);
  for (const solving of solvers.values()) {
    checkOrders(solving);
    checkColours(solving);
  }
  for (const piece of pieces) {
    checkSolver(piece, solvers.get(piece.puzzle)?.[0].kind);
  }
  checkCells(pieces);
}

/**
 * The cells of a piece: all that the rectangle of a door or shallow water
 * covers, and the one under the centre of any other piece.
 */
function cellsOf(object: MapObject, kind: PieceKind): { min: Cell; max: Cell } {
  if (kind === "door" || kind === "shallow_water") {
    const { minCol, minRow, maxCol, maxRow } = cellRange(areaOf(object));
    return {
      min: { col: minCol, row: minRow },
      max: { col: maxCol, row: maxRow },
    };
  }
  const centre = centreOf(object.rect());
  const cell = { col: Math.floor(centre.x), row: Math.floor(centre.y) };
  return { min: cell, max: cell };
}

function hasOrder(kind: PieceKind): boolean {
  return kind === "mushroom" || kind === "step_tile";
}

function readOrder(object: MapObject): number {
  const order = object.properties.raw("order");
  if (typeof order !== "number" || !Number.isInteger(order) || order < 1) {
    throw markerError(
      object,
      `property order is ${JSON.stringify(order)}; want a whole number of at least 1`,
    );
  }
  return order;
}

function readColour(object: MapObject): string {
  const colour = object.properties.text("colour");
  if (!MUSHROOM_COLOURS.has(colour)) {
    throw markerError(
      object,
      `property colour is "${colour}"; want red, blue, yellow, green or purple`,
    );
  }
  return colour;
}

/**
 * The pieces that solve each puzzle, by puzzle and in the order given. Throws
 * when a puzzle has more than one kind of them.
 */
function solversByPuzzle(
  pieces: readonly PuzzlePiece[],
): Map<string, PuzzlePiece[]> {
  const solvers = new Map<string, PuzzlePiece[]>();
  for (const piece of pieces) {
    if (!SOLVING_KINDS.has(piece.kind)) {
      continue;
    }
    const solving = solvers.get(piece.puzzle);
    if (!solving) {
      solvers.set(piece.puzzle, [piece]);
      continue;
    }
    const [first] = solving;
    if (first.kind !== piece.kind) {
      throw pieceError(
        piece,
        `${piece.kind} in puzzle "${piece.puzzle}", which object ${first.objectId} already makes a ${first.kind} puzzle; one puzzle holds one kind of solving piece`,
      );
    }
    solving.push(piece);
  }
  return solvers;
}

/** Checks that the pieces that solve one puzzle are numbered 1, 2, 3 and so on. */
function checkOrders(solving: readonly PuzzlePiece[]): void {
  const count = solving.length;
  const used = new Map<number, number>();
  for (const piece of solving) {
    const { kind, order, puzzle } = piece;
    if (!hasOrder(kind)) {
      continue;
    }
    if (order > count) {
      throw pieceError(
        piece,
        `${kind} has order ${order} but puzzle "${puzzle}" has ${count} pieces; want orders 1..${count} without gaps`,
      );
    }
    const first = used.get(order);
    if (first !== undefined) {
      throw pieceError(
        piece,
        `order ${order} in puzzle "${puzzle}" is already used by object ${first}`,
      );
    }
    used.set(order, piece.objectId);
  }
}

/** Checks that the mushrooms that solve one puzzle differ in colour. */
function checkColours(solving: readonly PuzzlePiece[]): void {
  const used = new Map<string, number>();
  for (const piece of solving) {
    const { kind, colour, puzzle } = piece;
    if (kind !== "mushroom") {
      continue;
    }
    const first = used.get(colour);
    if (first !== undefined) {
      throw pieceError(
        piece,
        `colour "${colour}" in puzzle "${puzzle}" is already used by object ${first}`,
      );
    }
    used.set(colour, piece.objectId);
  }
}

/**
 * Checks that a piece belongs to a puzzle it can play a part in. solver is the
 * kind of piece that solves its puzzle, undefined when the puzzle has none.
 */
function checkSolver(piece: PuzzlePiece, solver: PieceKind | undefined): void {
  const { kind, puzzle } = piece;
  if (kind === "push_block" && puzzle && solver !== "flower_switch") {
    throw pieceError(
      piece,
      `push_block puzzle "${puzzle}" has no flower_switch`,
    );
  }
  if (kind === "painting" && solver !== "mushroom") {
    throw pieceError(piece, `painting puzzle "${puzzle}" has no mushroom`);
  }
  if (kind === "door" && puzzle && !solver) {
    throw pieceError(
      piece,
      `door puzzle "${puzzle}" has no flower_switch, mushroom or step_tile`,
    );
  }
}

/** Checks that no two solid pieces stand on one cell. */
function checkCells(pieces: readonly PuzzlePiece[]): void {
  const standing = new Map<string, number>();
  for (const piece of pieces) {
    if (!isSolidPiece(piece.kind)) {
      continue;
    }
    for (let row = piece.min.row; row <= piece.max.row; row++) {
      for (let col = piece.min.col; col <= piece.max.col; col++) {
        const cell = `(${col},${row})`;
        const first = standing.get(cell);
        if (first !== undefined) {
          throw pieceError(
            piece,
            `${piece.kind} on cell ${cell}, where object ${first} already stands; two solid pieces cannot share a cell`,
          );
        }
        standing.set(cell, piece.objectId);
      }
    }
  }
}

function pieceError(piece: PuzzlePiece, problem: string): Error {
  return new Error(`objects object ${piece.objectId}: ${problem}`);
}
