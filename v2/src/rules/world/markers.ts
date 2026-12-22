import { type Rect, Vec } from "../geom/geom";
import {
  areaOf,
  centreOf,
  claim,
  markerError,
  requiredText,
} from "./markerObject";
import { type HeightArea, readHeightArea } from "./props";
import {
  checkPuzzles,
  isPieceKind,
  type PuzzlePiece,
  readPiece,
} from "./puzzle";
import {
  type Gate,
  linkDoors,
  readGate,
  readRoom,
  readRoomDoor,
  readWallSlot,
  type Room,
  type RoomDoor,
  type WallSlot,
} from "./rooms";
import type { GameMap, MapObject, ObjectLayer } from "./tilemap";

/** How many critters a spawn zone holds when the map does not say. */
const DEFAULT_ZONE_MAX = 3;

/** The wait before a spawn zone fills a freed place, when the map does not say. */
const DEFAULT_ZONE_RESPAWN_SECONDS = 60;

/** A named place where the critter arrives on the map. */
export interface Spawn {
  /** Unique among the map's spawns. */
  readonly name: string;
  readonly pos: Vec;
}

/** An area that moves the critter to a spawn of another map. */
export interface Warp {
  readonly rect: Rect;
  readonly targetMap: string;
  readonly targetSpawn: string;
}

/** An area where wild critters of one habitat appear and move. */
export interface SpawnZone {
  /**
   * The name the map gives the zone, or "zone-<object id>" when it gives none.
   * Unique among the map's spawn zones.
   */
  readonly id: string;
  readonly rect: Rect;
  readonly habitat: string;
  /** How many critters the zone holds at once. */
  readonly max: number;
  /** How long a freed place waits before it is filled again. */
  readonly respawnSeconds: number;
}

/** Where a villager starts and wanders. */
export interface NpcSpawn {
  /** The id of the object in the map file. */
  readonly objectId: number;
  /** Which villager it is, such as "mayor_owl"; unique on the map. */
  readonly id: string;
  /** Where the villager's feet start: the centre of its area. */
  readonly pos: Vec;
  /** Where the villager wanders; without a size for one that stands still. */
  readonly area: Rect;
}

/** Where an enemy stands when the map is entered. */
export interface EnemyMarker {
  /** The id of the object in the map file. */
  readonly objectId: number;
  /** Which enemy it is, such as "sulky_slime". */
  readonly enemyId: string;
  readonly pos: Vec;
  /** Whether the enemy is left out on the Little Explorer difficulty. */
  readonly explorerOnly: boolean;
}

/** Where a boss stands when the map is entered. */
export interface BossMarker {
  /** The id of the object in the map file. */
  readonly objectId: number;
  /** Which boss it is, such as "grumbling_grub". */
  readonly bossId: string;
  readonly pos: Vec;
}

/** An item that lies on the map, ready to be picked up. */
export interface ItemSpawn {
  /** The id of the object in the map file. */
  readonly objectId: number;
  /** Which item of the catalog it is, such as "berry". */
  readonly itemId: string;
  /** The quest the item belongs to; "" for none. */
  readonly quest: string;
  readonly pos: Vec;
}

/** What a map marks on its objects layer, each list in layer order. */
export interface Markers {
  readonly spawns: readonly Spawn[];
  readonly warps: readonly Warp[];
  readonly spawnZones: readonly SpawnZone[];
  readonly npcs: readonly NpcSpawn[];
  readonly enemies: readonly EnemyMarker[];
  readonly bosses: readonly BossMarker[];
  readonly items: readonly ItemSpawn[];
  readonly rooms: readonly Room[];
  readonly checkpoints: readonly Rect[];
  readonly gates: readonly Gate[];
  readonly wallSlots: readonly WallSlot[];
  readonly puzzles: readonly PuzzlePiece[];
  readonly heightAreas: readonly HeightArea[];
}

/**
 * Reads the markers of the objects layer of a map of cols x rows cells; a map
 * without the layer has none. An object of a type that is not a marker is
 * skipped. Throws, naming the object, on a spawn or room without a name; a
 * warp, spawn zone, room, room door, checkpoint or gate without an area; a
 * marker without a text it needs, such as a warp's target_map; a spawn zone
 * whose max or respawn_s is not a usable number; a room door whose room is not
 * there or does not lock its doors; a gate that nothing opens; a wall slot that
 * is not one tile on a cell of the map; a puzzle piece that readPiece or
 * checkPuzzles rejects; a height area that readHeightArea rejects; and a spawn
 * name, zone id, villager id or room name that is used twice.
 */
export function readMarkers(
  layer: ObjectLayer | undefined,
  cols: number,
  rows: number,
): Markers {
  const spawns: Spawn[] = [];
  const warps: Warp[] = [];
  const spawnZones: SpawnZone[] = [];
  const npcs: NpcSpawn[] = [];
  const enemies: EnemyMarker[] = [];
  const bosses: BossMarker[] = [];
  const items: ItemSpawn[] = [];
  const rooms: Omit<Room, "doors">[] = [];
  const doors: RoomDoor[] = [];
  const checkpoints: Rect[] = [];
  const gates: Gate[] = [];
  const wallSlots: WallSlot[] = [];
  const puzzles: PuzzlePiece[] = [];
  const heightAreas: HeightArea[] = [];
  const spawnNames = new Map<string, number>();
  const zoneIds = new Map<string, number>();
  const npcIds = new Map<string, number>();
  const roomNames = new Map<string, number>();

  for (const object of layer?.objects ?? []) {
    switch (object.type) {
      case "player_spawn": {
        const spawn = readSpawn(object);
        claim(spawnNames, spawn.name, object, "name");
        spawns.push(spawn);
        break;
      }
      case "warp":
        warps.push(readWarp(object));
        break;
      case "spawn_zone": {
        const zone = readSpawnZone(object);
        claim(zoneIds, zone.id, object, "id");
        spawnZones.push(zone);
        break;
      }
      case "npc": {
        const npc = readNpc(object);
        claim(npcIds, npc.id, object, "id");
        npcs.push(npc);
        break;
      }
      case "enemy":
        enemies.push(readEnemy(object));
        break;
      case "boss":
        bosses.push(readBoss(object));
        break;
      case "item":
        items.push(readItem(object));
        break;
      case "room": {
        const room = readRoom(object);
        claim(roomNames, room.id, object, "name");
        rooms.push(room);
        break;
      }
      case "room_door":
        doors.push(readRoomDoor(object));
        break;
      case "checkpoint":
        checkpoints.push(areaOf(object));
        break;
      case "gate":
        gates.push(readGate(object));
        break;
      case "wall_slot":
        wallSlots.push(readWallSlot(object, cols, rows));
        break;
      case "height_area":
        heightAreas.push(readHeightArea(object));
        break;
      default:
        if (isPieceKind(object.type)) {
          puzzles.push(readPiece(object, object.type, cols, rows));
        }
    }
  }
  checkPuzzles(puzzles);
  return {
    spawns,
    warps,
    spawnZones,
    npcs,
    enemies,
    bosses,
    items,
    rooms: linkDoors(rooms, doors),
    checkpoints,
    gates,
    wallSlots,
    puzzles,
    heightAreas,
  };
}

/**
 * Follows a warp: loads its target map and finds the place where the critter
 * arrives. Throws, naming the map, when load fails, and naming the map and the
 * spawn when the map does not have that spawn.
 */
export function resolveWarp(
  load: (name: string) => GameMap,
  warp: Warp,
): { map: GameMap; pos: Vec } {
  const owner = `warp to map "${warp.targetMap}"`;
  let map: GameMap;
  try {
    map = load(warp.targetMap);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${owner}: ${reason}`, { cause: error });
  }
  const pos = map.spawn(warp.targetSpawn);
  if (!pos) {
    throw new Error(`${owner}: no player_spawn named "${warp.targetSpawn}"`);
  }
  return { map, pos };
}

function readSpawn(object: MapObject): Spawn {
  if (!object.name) {
    throw markerError(object, "has no name");
  }
  return { name: object.name, pos: new Vec(object.x, object.y) };
}

function readWarp(object: MapObject): Warp {
  return {
    rect: areaOf(object),
    targetMap: requiredText(object, "target_map"),
    targetSpawn: requiredText(object, "target_spawn"),
  };
}

function readSpawnZone(object: MapObject): SpawnZone {
  const { properties } = object;
  const rect = areaOf(object);
  const habitat = requiredText(object, "habitat");
  const max = properties.has("max") ? properties.raw("max") : DEFAULT_ZONE_MAX;
  if (typeof max !== "number" || !Number.isInteger(max) || max < 1) {
    throw markerError(
      object,
      `property max is ${JSON.stringify(max)}; want a whole number of at least 1`,
    );
  }
  const respawnSeconds = properties.has("respawn_s")
    ? properties.raw("respawn_s")
    : DEFAULT_ZONE_RESPAWN_SECONDS;
  if (typeof respawnSeconds !== "number" || respawnSeconds < 0) {
    throw markerError(
      object,
      `property respawn_s is ${JSON.stringify(respawnSeconds)}; want a number of seconds of at least 0`,
    );
  }
  const id = object.name || `zone-${object.id}`;
  return { id, rect, habitat, max, respawnSeconds };
}

function readNpc(object: MapObject): NpcSpawn {
  const area = object.rect();
  return {
    objectId: object.id,
    id: requiredText(object, "id"),
    pos: centreOf(area),
    area,
  };
}

function readEnemy(object: MapObject): EnemyMarker {
  return {
    objectId: object.id,
    enemyId: requiredText(object, "enemy"),
    pos: new Vec(object.x, object.y),
    explorerOnly: object.properties.flag("explorer_only"),
  };
}

function readBoss(object: MapObject): BossMarker {
  return {
    objectId: object.id,
    bossId: requiredText(object, "boss"),
    pos: new Vec(object.x, object.y),
  };
}

function readItem(object: MapObject): ItemSpawn {
  return {
    objectId: object.id,
    itemId: requiredText(object, "item_id"),
    quest: object.properties.text("quest"),
    pos: centreOf(object.rect()),
  };
}
