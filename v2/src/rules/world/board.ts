import { dir, type Facing } from "../entity/facing";
import { Sequence } from "../puzzle/sequence";
import type { Cell, Grid } from "./collision";
import { createPots, type Pots, type PotsOptions } from "./pots";
import type { PuzzlePiece } from "./puzzle";
import type { GameMap } from "./tilemap";
import { blockPiece, standingWalls } from "./walls";

/** What the playthrough remembers about a map when its board is built. */
export interface BoardStart {
  /**
   * The puzzles solved before. Such a puzzle starts solved: its doors open, its
   * blocks on its switches, its mushrooms lit and its step tiles pressed.
   */
  readonly solved?: readonly string[];
  /** The object ids of the doors opened before, such as unlocked key doors. */
  readonly openDoors?: readonly number[];
  /** The object ids of the brambles cut before. */
  readonly cutBrambles?: readonly number[];
  /** Whether the critter can wade from the start. */
  readonly wading?: boolean;
}

/**
 * The live state of the puzzle pieces of one map, and the walls they make. A
 * method that takes an object id takes the piece's id in the map file, and
 * changes nothing for an id that is no piece of its kind.
 */
export interface Board {
  /**
   * The map's collision grid with every cell blocked where a block, a mushroom,
   * a standing pot, a closed door, a standing bramble or, until the critter
   * wades, shallow water is. It changes during play; the map's own grid does
   * not, and a wall of the map stays a wall whatever leaves its cell.
   */
  readonly walls: Grid;
  /**
   * Pushes the block on the cell one cell further and returns whether it moved.
   * It stays when the next cell is solid or outside the map. The puzzle is
   * solved once every one of its switches carries a block, whichever block.
   */
  push(from: Cell, facing: Facing): boolean;
  /**
   * Lights the mushroom and returns whether there is one. Lit in its puzzle's
   * order it stays lit, and the last one solves the puzzle. Out of order it puts
   * out all of them, but stays lit itself when it is the first of the order.
   * Nothing changes once the puzzle is solved.
   */
  light(objectId: number): boolean;
  /**
   * Presses every step tile on the cell and returns whether it has one. The
   * order works as it does for the mushrooms of light.
   */
  step(cell: Cell): boolean;
  /**
   * Lifts the standing pot off its cell and returns what it leaves there:
   * "heart", the id of an item, or "" for nothing. The critter carries the pot from
   * then on. Undefined when no such pot stands or the critter carries one already.
   */
  lift(objectId: number): string | undefined;
  /** The object id of the pot that the critter carries, as Pots has it. */
  readonly carriedPot: Pots["carried"];
  /** Throws the carried pot, as Pots has it. */
  readonly throwPot: Pots["throwCarried"];
  /** The pot in the air, as Pots has it. */
  readonly thrownPot: Pots["thrown"];
  /** Lets the thrown pot fly on, as Pots has it. */
  readonly flyPot: Pots["fly"];
  /**
   * Opens the key door and returns whether it is one; a puzzle door stays as it
   * is. The caller has taken the key.
   */
  unlock(objectId: number): boolean;
  /**
   * Cuts the bramble and returns whether it stood. The caller has checked that
   * the critter can cut it.
   */
  cut(objectId: number): boolean;
  /**
   * Opens all shallow water for good. The caller has checked that the critter
   * can wade.
   */
  wade(): void;
  /**
   * The puzzles solved since the last call, in the order they were solved. A
   * puzzle whose switches all carry a block on the map itself is among them from
   * the start; one that BoardStart lists as solved never is.
   */
  takeSolved(): string[];
  /**
   * Puts everything that is not solved back as the map has it, as after a nap:
   * every pot stands, also a carried or thrown one, and the blocks, mushrooms and
   * step tiles of an unsolved puzzle start over. A solved puzzle has its blocks on its switches again.
   * Doors, brambles and shallow water stay as they are.
   */
  startOver(): void;
  /** The cell the block stands on now; undefined when it is no block. */
  blockCell(objectId: number): Cell | undefined;
  /** The object id of the block that stands on the cell now, if one does. */
  blockAt(cell: Cell): number | undefined;
  /** Whether the mushroom is lit. */
  lit(objectId: number): boolean;
  /** Whether the step tile is pressed. */
  pressed(objectId: number): boolean;
  /** Whether the puzzle is solved. Once solved it stays so. */
  solved(puzzle: string): boolean;
  /** Whether the door is open. */
  doorOpen(objectId: number): boolean;
  /** Whether the pot still stands. */
  potStanding(objectId: number): boolean;
  /** Whether the bramble still stands. */
  brambleStanding(objectId: number): boolean;
  /** Whether the critter can wade, so that shallow water is open. */
  wading(): boolean;
}

/** A push block and the cell it stands on now. */
interface Block {
  readonly piece: PuzzlePiece;
  cell: Cell;
}

/**
 * The board of a map as play starts: every piece where the map has it, except
 * for what start remembers. A pot without holds rolls the drops with rng; without
 * them it leaves nothing.
 */
export function createBoard(
  map: Pick<GameMap, "collision" | "puzzles">,
  start: BoardStart = {},
  { drops, rng }: Omit<PotsOptions, "walls"> = { drops: [], rng: () => 1 },
): Board {
  const walls = standingWalls(map);
  const pots = createPots(map.puzzles, { walls, drops, rng });
  const blocks: Block[] = map.puzzles
    .filter(({ kind }) => kind === "push_block")
    .map((piece) => ({ piece, cell: piece.min }));
  const switches = new Map<string, Cell[]>();
  for (const { kind, puzzle, min } of map.puzzles) {
    if (kind === "flower_switch") {
      switches.set(puzzle, [...(switches.get(puzzle) ?? []), min]);
    }
  }
  let sequences = createSequences(map.puzzles);

  const solved = new Set<string>();
  const openDoors = new Set<number>();
  const cutBrambles = new Set<number>();
  let wading = false;
  let newlySolved: string[] = [];

  function find(
    kind: PuzzlePiece["kind"],
    objectId: number,
  ): PuzzlePiece | undefined {
    return map.puzzles.find(
      (piece) => piece.kind === kind && piece.objectId === objectId,
    );
  }

  function free(piece: PuzzlePiece): void {
    blockPiece(walls, piece, false);
  }

  function blockOn(cell: Cell): Block | undefined {
    return blocks.find((block) => sameCell(block.cell, cell));
  }

  function moveBlock(block: Block, to: Cell): void {
    blockPiece(walls, { min: block.cell, max: block.cell }, false);
    blockPiece(walls, { min: to, max: to }, true);
    block.cell = to;
  }

  /**
   * Moves the blocks of the puzzle, in layer order, onto its switches without a
   * block. Blocks without a switch left for them stay where they are.
   */
  function placeOnSwitches(puzzle: string): void {
    const cells = switches.get(puzzle) ?? [];
    const empty = cells.filter((cell) => !blockOn(cell));
    for (const block of blocks) {
      const placed = cells.some((cell) => sameCell(cell, block.cell));
      if (block.piece.puzzle !== puzzle || placed) {
        continue;
      }
      const cell = empty.shift();
      if (!cell) {
        return;
      }
      moveBlock(block, cell);
    }
  }

  function openDoor(door: PuzzlePiece): void {
    if (!openDoors.has(door.objectId)) {
      openDoors.add(door.objectId);
      free(door);
    }
  }

  function openDoorsOf(puzzle: string): void {
    for (const piece of map.puzzles) {
      if (piece.kind === "door" && piece.puzzle === puzzle) {
        openDoor(piece);
      }
    }
  }

  function solve(puzzle: string): void {
    solved.add(puzzle);
    newlySolved.push(puzzle);
    openDoorsOf(puzzle);
  }

  function checkSwitches(): void {
    for (const [puzzle, cells] of switches) {
      if (!solved.has(puzzle) && cells.every(blockOn)) {
        solve(puzzle);
      }
    }
  }

  function press({ puzzle, order }: PuzzlePiece): void {
    if (
      !solved.has(puzzle) &&
      sequences.get(puzzle)?.press(order - 1) === "solved"
    ) {
      solve(puzzle);
    }
  }

  /** Whether a mushroom is lit or a step tile is pressed. */
  function isOn(piece: PuzzlePiece | undefined): boolean {
    if (!piece) {
      return false;
    }
    const progress = sequences.get(piece.puzzle)?.progress ?? 0;
    return solved.has(piece.puzzle) || piece.order <= progress;
  }

  function cut(objectId: number): boolean {
    const bramble = find("bramble", objectId);
    if (!bramble || cutBrambles.has(objectId)) {
      return false;
    }
    cutBrambles.add(objectId);
    free(bramble);
    return true;
  }

  function wade(): void {
    if (!wading) {
      wading = true;
      map.puzzles.filter(({ kind }) => kind === "shallow_water").forEach(free);
    }
  }

  for (const puzzle of start.solved ?? []) {
    // A save may name a puzzle that the map no longer has.
    if (switches.has(puzzle) || sequences.has(puzzle)) {
      solved.add(puzzle);
      placeOnSwitches(puzzle);
      openDoorsOf(puzzle);
    }
  }
  for (const objectId of start.openDoors ?? []) {
    const door = find("door", objectId);
    if (door) {
      openDoor(door);
    }
  }
  start.cutBrambles?.forEach(cut);
  if (start.wading) {
    wade();
  }
  checkSwitches();

  return {
    walls,
    push(from, facing) {
      const block = blockOn(from);
      const { x, y } = dir(facing);
      const to = { col: from.col + x, row: from.row + y };
      if (!block || !walls.open(to.col, to.row)) {
        return false;
      }
      moveBlock(block, to);
      checkSwitches();
      return true;
    },
    light(objectId) {
      const mushroom = find("mushroom", objectId);
      if (mushroom) {
        press(mushroom);
      }
      return mushroom !== undefined;
    },
    step(cell) {
      const tiles = map.puzzles.filter(
        ({ kind, min }) => kind === "step_tile" && sameCell(min, cell),
      );
      tiles.forEach(press);
      return tiles.length > 0;
    },
    lift: pots.lift,
    carriedPot: pots.carried,
    throwPot: pots.throwCarried,
    thrownPot: pots.thrown,
    flyPot: pots.fly,
    startOver() {
      // All off the grid first: one may stand where another one or a pot belongs.
      blocks.forEach(({ cell }) => {
        blockPiece(walls, { min: cell, max: cell }, false);
      });
      pots.standAgain();
      for (const block of blocks) {
        block.cell = block.piece.min;
        blockPiece(walls, block.piece, true);
      }
      sequences = createSequences(map.puzzles);
      solved.forEach(placeOnSwitches);
    },
    unlock(objectId) {
      const door = find("door", objectId);
      if (!door?.key) {
        return false;
      }
      openDoor(door);
      return true;
    },
    cut,
    wade,
    takeSolved() {
      const puzzles = newlySolved;
      newlySolved = [];
      return puzzles;
    },
    blockCell: (objectId) =>
      blocks.find(({ piece }) => piece.objectId === objectId)?.cell,
    blockAt: (cell) => blockOn(cell)?.piece.objectId,
    lit: (objectId) => isOn(find("mushroom", objectId)),
    pressed: (objectId) => isOn(find("step_tile", objectId)),
    solved: (puzzle) => solved.has(puzzle),
    doorOpen: (objectId) => openDoors.has(objectId),
    potStanding: (objectId) =>
      pots.standing().some((pot) => pot.objectId === objectId),
    brambleStanding: (objectId) =>
      find("bramble", objectId) !== undefined && !cutBrambles.has(objectId),
    wading: () => wading,
  };
}

/** The sequence of every puzzle that mushrooms or step tiles solve. */
function createSequences(
  pieces: readonly PuzzlePiece[],
): Map<string, Sequence> {
  const counts = new Map<string, number>();
  for (const { kind, puzzle } of pieces) {
    if (kind === "mushroom" || kind === "step_tile") {
      counts.set(puzzle, (counts.get(puzzle) ?? 0) + 1);
    }
  }
  // Reading the map has checked that the orders of a puzzle run from 1 to n.
  return new Map(
    [...counts].map(([puzzle, count]) => [puzzle, new Sequence(count)]),
  );
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}
