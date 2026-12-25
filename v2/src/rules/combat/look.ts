import type { Face } from "../anim/face";
import { BOSS_KINDS } from "../entity/boss";
import type { WorldPoint } from "../world/space";
import type { Phase } from "./behaviour";

/** How an enemy looks at one moment, on top of its idle and its walk. */
export interface EnemyLook {
  /** From where its feet are to where they are drawn, in world units. */
  readonly offset: WorldPoint;
  /** How large it is drawn, about its feet; 1 is its usual size. */
  readonly scale: { readonly width: number; readonly height: number };
  readonly face: Face;
  /** How white it is, from 0 for its own colours to 1 for all white. */
  readonly whiteness: number;
}

type Pose = Pick<EnemyLook, "offset" | "scale">;

/** How a boss looks at one moment, on top of its idle. */
export interface BossLook extends Omit<EnemyLook, "whiteness"> {
  /** Turns it about a point above its feet; left out while it stays upright. */
  readonly spin?: Spin;
  /** Whether the pictures that say "hit me now" show above it. */
  readonly marked: boolean;
}

export interface Spin {
  /** How far it is turned, in radians, clockwise as seen from its front. */
  readonly turn: number;
  /** How high above its feet the point is, in world units. */
  readonly height: number;
}

/**
 * How many times a second an enemy or a boss that winds up shakes from side to
 * side.
 */
const SHAKES_PER_SECOND = 12;

/** How far an enemy shakes to each side, in world units. */
const SHAKE_WIDTH = 0.0625;

/** The same for a boss. */
const BOSS_SHAKE_WIDTH = 0.09375;

/** How far a rolling boss turns in a second, in radians. */
const ROLL_TURN_RATE = 8;

const AT_REST: Pose = {
  offset: { x: 0, y: 0, z: 0 },
  scale: { width: 1, height: 1 },
};

/**
 * How the enemy with this id shows what it does at a time in seconds: every enemy
 * has a wind-up of its own that the child can see. A defeated one only smiles,
 * whatever its phase, a sleeping one shuts its eyes, and flash is how white a hit
 * makes it.
 */
export function enemyLook(
  enemyId: string,
  phase: Phase,
  defeated: boolean,
  flash: number,
  seconds: number,
  asleep = false,
): EnemyLook {
  const awakeFace = defeated ? "happy" : "default";
  return {
    ...(defeated ? AT_REST : poseOf(enemyId, phase, seconds)),
    face: asleep ? "closed" : awakeFace,
    whiteness: flash,
  };
}

function poseOf(enemyId: string, phase: Phase, seconds: number): Pose {
  switch (enemyId) {
    case "sulky_slime":
      if (phase === "telegraph") {
        return { ...AT_REST, scale: { width: 1.15, height: 0.75 } };
      }
      // It hops.
      return phase === "attack"
        ? {
            offset: { x: 0, y: 0.1875, z: 0 },
            scale: { width: 0.9, height: 1.1 },
          }
        : AT_REST;
    case "grumpy_mushroom":
      return phase === "telegraph"
        ? { ...AT_REST, scale: { width: 1.25, height: 1.25 } }
        : AT_REST;
    case "thistle_beast":
    case "rolling_pinecone":
    case "buzzy_bee":
      return phase === "telegraph" ? shaking(seconds, SHAKE_WIDTH) : AT_REST;
    default:
      return AT_REST;
  }
}

/** To the sides of the screen, where the shake shows whichever way it faces. */
function shaking(seconds: number, width: number): Pose {
  const x = width * Math.sin(2 * Math.PI * SHAKES_PER_SECOND * seconds);
  return { ...AT_REST, offset: { x, y: 0, z: 0 } };
}

/**
 * How the boss with this id shows the stage of its script at a time in seconds.
 * It shakes before it rolls, scuttles or flies, and swells before it spits. In
 * the one stage in which it can be hit it is squashed, still and marked. A hungry
 * boss and a friend only smile, whatever the stage.
 */
export function bossLook(
  bossId: string,
  stage: string,
  hungry: boolean,
  friend: boolean,
  seconds: number,
): BossLook {
  if (hungry || friend) {
    return { ...AT_REST, face: "happy", marked: false };
  }
  const kind = BOSS_KINDS.get(bossId);
  if (stage === kind?.vulnerableStage) {
    return {
      ...AT_REST,
      scale: { width: 1.05, height: 0.7 },
      face: "closed",
      marked: true,
    };
  }
  const look = { face: "default", marked: false } as const;
  switch (stage) {
    case "roll_wind_up":
    case "scuttle_wind_up":
    case "fly_wind_up":
      return { ...look, ...shaking(seconds, BOSS_SHAKE_WIDTH) };
    case "spit_wind_up":
    case "bubble_wind_up":
      // v1 swells only the cheeks, which are no part of their own in 3D.
      return { ...look, ...AT_REST, scale: { width: 1.1, height: 1.1 } };
    case "roll":
      return {
        ...look,
        ...AT_REST,
        scale: { width: 0.8, height: 0.85 },
        spin: {
          turn: ROLL_TURN_RATE * seconds,
          height: (kind?.size ?? 0) / 2,
        },
      };
    case "scuttle":
      return { ...look, ...AT_REST, scale: { width: 0.8, height: 0.85 } };
    case "fly":
      return { ...look, ...AT_REST, scale: { width: 0.95, height: 1.05 } };
    default:
      return { ...look, ...AT_REST };
  }
}
