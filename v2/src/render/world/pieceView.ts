import {
  Group,
  MathUtils,
  type Mesh,
  type MeshLambertMaterial,
  type Object3D,
  Vector3,
} from "three";
import type { Rect } from "../../rules/geom/geom";
import type { Board } from "../../rules/world/board";
import { type Cell, cellsRect } from "../../rules/world/collision";
import { centreOf } from "../../rules/world/markerObject";
import type { PuzzlePiece } from "../../rules/world/puzzle";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { disposeObject3D } from "../dispose";
import { mushroomColor, PALETTE, type PaletteColor } from "../palette";
import {
  buildPieceMesh,
  type DrawnPiece,
  paintingColours,
} from "./pieceModels";

/** How long a pushed block takes to slide to its new cell, in seconds. */
const SLIDE_SECONDS = 0.15;

/** How much of its own colour a lit mushroom gives off. */
const MUSHROOM_GLOW = 0.6;
/** How much yellow a pressed step tile gives off. */
const TILE_GLOW = 0.35;
/** How much pink a switch under a block gives off. */
const SWITCH_GLOW = 0.6;

/** The height of a pressed step tile, which sinks into the ground. */
const PRESSED_HEIGHT = 0.4;
/** The width of a switch under a block: its rim shows around the block. */
const BLOOMING_WIDTH = 1.2;

type PieceMesh = ReturnType<typeof buildPieceMesh>;

/** Brings one mesh up to date with the board. */
type Refresh = (board: Board, dtSeconds: number) => void;

/**
 * The gates, the doors of the rooms and the puzzle pieces of one map, as they are
 * drawn, except its pots: those belong to MapScene.
 */
export interface PieceView {
  /** What to add to the scene: one mesh for each piece, gate and room door. */
  readonly object: Object3D;
  /**
   * Shows the pieces as the board has them now, and exactly the gates that
   * gateClosed is true for, by their object id. A block that was pushed slides
   * to its new cell while dtSeconds, the time since the last update, adds up.
   * The first update puts every block on its cell at once.
   */
  update(
    board: Board,
    gateClosed: (objectId: number) => boolean,
    dtSeconds: number,
  ): void;
  /**
   * Shows exactly the doors of the rooms that locked is true for, by the room's
   * id. None show before the first call.
   */
  showRoomDoors(locked: (roomId: string) => boolean): void;
  /** Frees what the meshes hold on the GPU. */
  dispose(): void;
}

/**
 * Builds the pieces, the gates and the room doors of the map. Until the first
 * update all pieces and gates show, where the map has them, but no room door.
 */
export function createPieceView(map: GameMap): PieceView {
  const object = new Group();

  const pieces = map.puzzles.flatMap((piece) => {
    const { kind, min, max, puzzle, order, colour, key } = piece;
    if (kind === "pot") {
      return [];
    }
    const mesh = buildPieceMesh(kind, {
      width: max.col - min.col + 1,
      depth: max.row - min.row + 1,
      colour,
      colours: paintingColours(map.puzzles, puzzle),
      order,
      key,
    });
    mesh.position.copy(middleOf(map, cellsRect(min, max)));
    object.add(mesh);
    return refresher(map, kind, piece, mesh);
  });

  const gates = map.gates.map(({ objectId, rect, needs }) => {
    const mesh = buildPieceMesh(`${needs}_gate`, {
      width: rect.max.x - rect.min.x,
      depth: rect.max.y - rect.min.y,
    });
    mesh.position.copy(middleOf(map, rect));
    object.add(mesh);
    return { objectId, mesh };
  });

  const roomDoors = map.rooms.flatMap(({ id: roomId, doors }) =>
    doors.map((rect) => {
      const mesh = buildPieceMesh("room_door", {
        width: rect.max.x - rect.min.x,
        depth: rect.max.y - rect.min.y,
      });
      mesh.position.copy(middleOf(map, rect));
      mesh.visible = false;
      object.add(mesh);
      return { roomId, mesh };
    }),
  );

  return {
    object,
    update(board, gateClosed, dtSeconds) {
      pieces.forEach((refresh) => refresh(board, dtSeconds));
      for (const { objectId, mesh } of gates) {
        mesh.visible = gateClosed(objectId);
      }
    },
    showRoomDoors(locked) {
      for (const { roomId, mesh } of roomDoors) {
        mesh.visible = locked(roomId);
      }
    },
    dispose() {
      disposeObject3D(object);
    },
  };
}

/** What a piece of this kind has to do to look as the board has it. */
function refresher(
  map: GameMap,
  kind: DrawnPiece,
  { objectId, min, colour }: PuzzlePiece,
  mesh: PieceMesh,
): Refresh {
  switch (kind) {
    case "push_block":
      return slider(map, objectId, mesh);
    case "door":
      return (board) => {
        mesh.visible = !board.doorOpen(objectId);
      };
    case "bramble":
      return (board) => {
        mesh.visible = board.brambleStanding(objectId);
      };
    case "mushroom": {
      const glow = glower(mesh, mushroomColor(colour), MUSHROOM_GLOW);
      return (board) => glow(board.lit(objectId));
    }
    case "step_tile": {
      const glow = glower(mesh, PALETTE.sunnyYellow, TILE_GLOW);
      return (board) => {
        const pressed = board.pressed(objectId);
        glow(pressed);
        mesh.scale.setY(pressed ? PRESSED_HEIGHT : 1);
      };
    }
    case "flower_switch": {
      const glow = glower(mesh, PALETTE.blossomPink, SWITCH_GLOW);
      return (board) => {
        const on = board.blockAt(min) !== undefined;
        glow(on);
        const width = on ? BLOOMING_WIDTH : 1;
        mesh.scale.set(width, 1, width);
      };
    }
    case "painting":
    case "shallow_water":
      return () => {};
  }
}

/** Puts a block on its cell at first, and from then on slides it there. */
function slider(map: GameMap, objectId: number, mesh: Mesh): Refresh {
  const from = new Vector3();
  const to = new Vector3();
  let cell: Cell | undefined;
  let seconds = 0;

  return (board, dtSeconds) => {
    const now = board.blockCell(objectId);
    if (!now) {
      return;
    }
    if (now.col !== cell?.col || now.row !== cell.row) {
      to.copy(middleOf(map, cellsRect(now, now)));
      // Pushed again on its way, it goes on from where it is drawn.
      from.copy(cell ? mesh.position : to);
      cell = now;
      seconds = 0;
    }
    seconds += dtSeconds;
    const way = MathUtils.smoothstep(seconds, 0, SLIDE_SECONDS);
    mesh.position.lerpVectors(from, to, way);
  };
}

/**
 * Makes the whole mesh give off this much of the colour, or nothing. Only the
 * strength changes later, so three.js keeps the shader.
 */
function glower(
  { material }: Mesh<PieceMesh["geometry"], MeshLambertMaterial>,
  color: PaletteColor,
  strength: number,
): (on: boolean) => void {
  material.emissive.set(color);
  material.emissiveIntensity = 0;
  return (on) => {
    material.emissiveIntensity = on ? strength : 0;
  };
}

/** The middle of an area of the map, on top of the ground there. */
function middleOf(map: GameMap, area: Rect): Vector3 {
  const middle = centreOf(area);
  const ground = map.heightAt(Math.floor(middle.x), Math.floor(middle.y));
  const { x, y, z } = toWorld(middle, ground);
  return new Vector3(x, y, z);
}
