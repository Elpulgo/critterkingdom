import type { Rect } from "../geom/geom";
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
