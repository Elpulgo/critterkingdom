import { Rect, Vec } from "../geom/geom";
import { ENEMY_SIZE, rest } from "./behaviour";
import type { Action, Behaviour, Phase } from "./behaviour";
import { reached } from "./health";
import type { Clock } from "./health";

/** How near the critter must come before the enemy puffs up, in world units. */
const NOTICE_RANGE = 3.5;

/** How far a spore flies before it vanishes, in world units. */
const SPORE_RANGE = 3;

/** The width and height of the box a spore hurts with, in world units. */
const SPORE_SIZE = 0.625;

/** How long the enemy rests after its spores vanished. */
const RECOVER_SECONDS = 1.2;

/** Where the spores fly: up, down, left and right. */
const SPORE_DIRS = [
  new Vec(0, -1),
  new Vec(0, 1),
  new Vec(-1, 0),
  new Vec(1, 0),
];

/**
 * The puff behaviour: the enemy never moves. When the critter is near, it puffs
 * up, sends four spores up, down, left and right from its middle until they
 * vanish SPORE_RANGE away, and rests. Only the spores hurt, never its body.
 */
export class Puff implements Behaviour {
  private readonly clock: Clock;
  private readonly telegraphSeconds: number;
  private readonly speed: number;

  private phase: Phase = "idle";
  /** The clock time at which the phase began. */
  private start = 0;

  /** The speed of the spores is in world units per second and must be positive. */
  constructor(clock: Clock, telegraphSeconds: number, speed: number) {
    this.clock = clock;
    this.telegraphSeconds = telegraphSeconds;
    this.speed = speed;
  }

  /**
   * Each phase begins at the exact time the one before it ended, so the spores
   * fly the same way however the steps fall. The step in which they reach their
   * range is still an attack, so every puff has a step that hurts.
   */
  step(self: Vec, target: Vec): Action {
    const now = this.clock();
    if (this.phase === "recover") {
      if (!reached(now, this.start + RECOVER_SECONDS)) {
        return rest("recover");
      }
      this.phase = "idle";
    }
    if (this.phase === "idle") {
      if (target.sub(self).len() > NOTICE_RANGE) {
        return rest("idle");
      }
      this.phase = "telegraph";
      this.start = now;
    }
    if (this.phase === "telegraph") {
      const end = this.start + this.telegraphSeconds;
      if (!reached(now, end)) {
        return rest("telegraph");
      }
      this.phase = "attack";
      this.start = end;
    }

    const end = this.start + SPORE_RANGE / this.speed;
    const arrived = reached(now, end);
    const distance = arrived ? SPORE_RANGE : this.speed * (now - this.start);
    if (arrived) {
      this.phase = "recover";
      this.start = end;
    }
    return { ...rest("attack"), hazards: spores(self, distance) };
  }
}

/**
 * The boxes of the spores that flew distance from the middle of an enemy at
 * pos, in the order of SPORE_DIRS.
 */
function spores(pos: Vec, distance: number): Rect[] {
  const middle = pos.sub(new Vec(0, ENEMY_SIZE / 2));
  const half = new Vec(SPORE_SIZE / 2, SPORE_SIZE / 2);
  return SPORE_DIRS.map((dir) => {
    const centre = middle.add(dir.scale(distance));
    return new Rect(centre.sub(half), centre.add(half));
  });
}
