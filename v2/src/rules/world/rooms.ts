import type { Rect, Vec } from "../geom/geom";
import { blockedArea, type Grid } from "./collision";
import { areaOf, markerError, requiredText } from "./markerObject";
import type { MapObject } from "./tilemap";

/** An area whose enemies the critter can clear. */
export interface Room {
  /** The name the map gives the room, unique among the map's rooms. */
  readonly id: string;
  readonly rect: Rect;
  /** Whether the doors stay shut while an enemy of the room is undefeated. */
  readonly locksDoors: boolean;
  /** The areas of the room's doors, in layer order. */
  readonly doors: readonly Rect[];
}

/** A door that is not linked to its room yet, which may come later in the layer. */
export interface RoomDoor {
  readonly object: MapObject;
  /** The id of the room that the door belongs to. */
  readonly room: string;
  readonly rect: Rect;
}

/**
 * What opens a gate: "light" is a companion that lights the dark or a lantern,
 * "quest" is the end of the gate's quest.
 */
export type GateNeeds = "light" | "quest";

/** An area that blocks the way until the gate is opened. */
export interface Gate {
  /** The id of the object in the map file. */
  readonly objectId: number;
  readonly rect: Rect;
  readonly needs: GateNeeds;
  /** The quest whose end opens a gate that needs one; "" when the map names none. */
  readonly quest: string;
}

/** One tile of a wall where a sticker can hang. */
export interface WallSlot {
  /** The id of the object in the map file. */
  readonly objectId: number;
  readonly rect: Rect;
}

/**
 * Reads a room, without its doors. Throws, naming the object, when it has no
 * name or no area.
 */
export function readRoom(object: MapObject): Omit<Room, "doors"> {
  if (!object.name) {
    throw markerError(object, "has no name");
  }
  return {
    id: object.name,
    rect: areaOf(object),
    locksDoors: object.properties.flag("locks_doors"),
  };
}

/**
 * Reads a door of a room. Throws, naming the object, when it has no area or
 * does not say which room it belongs to.
 */
export function readRoomDoor(object: MapObject): RoomDoor {
  return {
    object,
    rect: areaOf(object),
    room: requiredText(object, "room"),
  };
}

/**
 * Gives every room the doors that name it, both in the order given. Room ids
 * must be unique. Throws, naming the door's object and the room, when a door
 * names a room that is not there or that does not lock its doors.
 */
export function linkDoors(
  rooms: readonly Omit<Room, "doors">[],
  doors: readonly RoomDoor[],
): Room[] {
  const linked = new Map(
    rooms.map((room) => [room.id, { ...room, doors: [] as Rect[] }]),
  );
  for (const door of doors) {
    const room = linked.get(door.room);
    if (!room) {
      throw markerError(
        door.object,
        `names room "${door.room}", which the map does not have`,
      );
    }
    if (!room.locksDoors) {
      throw markerError(
        door.object,
        `names room "${door.room}", which has no locks_doors`,
      );
    }
    room.doors.push(door.rect);
  }
  return [...linked.values()];
}

/**
 * Reads a gate. Throws, naming the object, when it has no area, needs something
 * that opens no gate, or needs a quest without saying which.
 */
export function readGate(object: MapObject): Gate {
  const rect = areaOf(object);
  const needs = object.properties.text("needs");
  if (needs !== "light" && needs !== "quest") {
    throw markerError(
      object,
      `property needs is "${needs}"; want "light" or "quest"`,
    );
  }
  const quest = object.properties.text("quest");
  if (needs === "quest" && !quest) {
    throw markerError(object, "needs quest but has no string property quest");
  }
  return { objectId: object.id, rect, needs, quest };
}

/**
 * Reads a wall slot of a map of cols x rows cells. Throws, naming the object,
 * when it does not cover exactly one cell of the map.
 */
export function readWallSlot(
  object: MapObject,
  cols: number,
  rows: number,
): WallSlot {
  if (object.w !== 1 || object.h !== 1) {
    throw markerError(
      object,
      `has size ${object.w}x${object.h}; want one tile, 1x1`,
    );
  }
  const rect = object.rect();
  const { x: col, y: row } = rect.min;
  if (
    !Number.isInteger(col) ||
    !Number.isInteger(row) ||
    col < 0 ||
    row < 0 ||
    col >= cols ||
    row >= rows
  ) {
    throw markerError(
      object,
      `starts at (${col}, ${row}); want it on a cell of the map's ${cols}x${rows} cells`,
    );
  }
  return { objectId: object.id, rect };
}

/** What a room needs to know about an enemy. */
export interface RoomEnemy {
  /** Where its feet are, in world units. */
  readonly pos: Vec;
  defeated(): boolean;
}

/** What an update did to the rooms of a map. */
export interface RoomChanges {
  /** The ids of the rooms that were cleared, in the order of the map. */
  readonly cleared: readonly string[];
  /** Whether any door shut or opened. */
  readonly doorsMoved: boolean;
}

/** The rooms of one map during one visit, whose shut doors block their cells. */
export interface RoomLocks<Enemy extends RoomEnemy> {
  /**
   * Clears each room whose enemies are all defeated, once, and opens its doors
   * for the rest of the visit. Shuts the doors of each other room that locks them,
   * has an undefeated enemy, and holds the whole of feetBox clear of its doors, so
   * that nobody is ever shut in a doorway or outside. Without mayLock no doors
   * shut, but those that are shut already stay so until their room is cleared.
   */
  update(feetBox: Rect, mayLock?: boolean): RoomChanges;
  /**
   * Readies the rooms for the enemies that come back after a nap, each at its
   * start. A cleared room stays cleared, and its enemies are left out of the ones
   * returned. Every other room opens its doors and takes its new enemies.
   */
  startOver(enemies: readonly Enemy[]): Enemy[];
  /** Whether the enemy belongs to a room. */
  holds(enemy: Enemy): boolean;
  /** Whether the doors of the room with this id are shut. */
  locked(roomId: string): boolean;
  /** Whether pos is inside a room whose doors are shut. */
  lockedAt(pos: Vec): boolean;
}

/** A room on this visit. */
interface RoomState<Enemy> {
  readonly room: Room;
  enemies: Enemy[];
  locked: boolean;
  cleared: boolean;
}

/**
 * The rooms on the walls of their map, open and not cleared. Each enemy must stand
 * at its start, and belongs to the first room whose area holds it, wherever it
 * goes later. A room without enemies never locks and is never cleared.
 */
export function createRoomLocks<Enemy extends RoomEnemy>(
  rooms: readonly Room[],
  walls: Grid,
  enemies: readonly Enemy[],
): RoomLocks<Enemy> {
  const states = rooms.map((room): RoomState<Enemy> => ({
    room,
    enemies: [],
    locked: false,
    cleared: false,
  }));
  assign(enemies);

  /** Gives every enemy to its room, except those of cleared rooms, and returns the rest. */
  function assign(spawned: readonly Enemy[]): Enemy[] {
    return spawned.filter((enemy) => {
      const state = states.find(({ room }) => room.rect.contains(enemy.pos));
      if (state?.cleared) {
        return false;
      }
      state?.enemies.push(enemy);
      return true;
    });
  }

  function shut(state: RoomState<Enemy>): void {
    state.locked = true;
    state.room.doors.forEach((door) => walls.setBlocked(door, true));
  }

  function open(state: RoomState<Enemy>): void {
    state.locked = false;
    state.room.doors.forEach((door) => walls.setBlocked(door, false));
    // Two rooms may share a cell of their doors.
    states.filter(({ locked }) => locked).forEach(shut);
  }

  return {
    update(feetBox, mayLock = true) {
      const cleared: string[] = [];
      let doorsMoved = false;
      for (const state of states.filter((other) => !other.cleared)) {
        const { room, enemies: own, locked } = state;
        if (own.length === 0) {
          continue;
        }
        if (own.every((enemy) => enemy.defeated())) {
          state.cleared = true;
          cleared.push(room.id);
          if (locked) {
            open(state);
            doorsMoved = true;
          }
        } else if (
          mayLock &&
          !locked &&
          room.locksDoors &&
          stepsIn(room, feetBox)
        ) {
          shut(state);
          doorsMoved = true;
        }
      }
      return { cleared, doorsMoved };
    },
    startOver(spawned) {
      for (const state of states) {
        state.enemies = [];
        if (state.locked) {
          open(state);
        }
      }
      return assign(spawned);
    },
    holds: (enemy) => states.some(({ enemies: own }) => own.includes(enemy)),
    locked: (roomId) =>
      states.some(({ locked, room }) => locked && room.id === roomId),
    lockedAt: (pos) =>
      states.some(({ locked, room }) => locked && room.rect.contains(pos)),
  };
}

/** Whether the whole box is inside the room and touches no cell of its doors. */
function stepsIn({ rect, doors }: Room, box: Rect): boolean {
  return (
    rect.contains(box.min) &&
    rect.contains(box.max) &&
    !doors.some((door) => box.overlaps(blockedArea(door)))
  );
}
