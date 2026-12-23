import type { Face } from "../anim/face";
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

/** How many times a second an enemy that winds up shakes from side to side. */
const SHAKES_PER_SECOND = 12;

/** How far it shakes to each side, in world units. */
const SHAKE_WIDTH = 0.0625;

const AT_REST: Pose = {
  offset: { x: 0, y: 0, z: 0 },
  scale: { width: 1, height: 1 },
};

/**
 * How the enemy with this id shows what it does at a time in seconds: every enemy
 * has a wind-up of its own that the child can see. A defeated one only smiles,
 * whatever its phase, and flash is how white a hit makes it.
 */
export function enemyLook(
  enemyId: string,
  phase: Phase,
  defeated: boolean,
  flash: number,
  seconds: number,
): EnemyLook {
  return {
    ...(defeated ? AT_REST : poseOf(enemyId, phase, seconds)),
    face: defeated ? "happy" : "default",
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
      return phase === "telegraph" ? shaking(seconds) : AT_REST;
    default:
      return AT_REST;
  }
}

/** To the sides of the screen, where the shake shows whichever way it faces. */
function shaking(seconds: number): Pose {
  const x = SHAKE_WIDTH * Math.sin(2 * Math.PI * SHAKES_PER_SECOND * seconds);
  return { ...AT_REST, offset: { x, y: 0, z: 0 } };
}
