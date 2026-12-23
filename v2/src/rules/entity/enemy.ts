import { WORLD_PIXELS_PER_UNIT } from "../anim/pose";
import { enemyBox, newBehaviour, rest } from "../combat/behaviour";
import type { Action, Behaviour, Phase } from "../combat/behaviour";
import { hurtBox } from "../combat/boxes";
import type { EnemyDef } from "../combat/enemies";
import { reached } from "../combat/health";
import type { Clock } from "../combat/health";
import { type Rect, Vec } from "../geom/geom";
import { feetBox, type Walls } from "./body";
import { type Facing, facingAlong, toward } from "./facing";

/** How fast a defeated enemy runs from the critter, in world units per second. */
export const RUN_OFF_SPEED = 3.75;

/** How long a defeated enemy runs off, smiling, before it is gone. */
export const RUN_OFF_SECONDS = 1;

/** How long an enemy is white after a hit that takes hit points. */
export const HIT_FLASH_SECONDS = 0.1;

/**
 * How much shorter than wanted a move may come out from rounding alone, in
 * world units, before it counts as blocked.
 */
const BLOCK_SLACK = 1e-6 / WORLD_PIXELS_PER_UNIT;

/**
 * An enemy on the map: where it stands, its hit points, what its behaviour does
 * in each step, and its defeat and run-off once the hit points are gone.
 */
export class Enemy {
  /** Where the enemy's feet touch the ground, in world units. */
  pos: Vec;
  /**
   * Which way the enemy faces: it turns to the critter when its wind-up begins,
   * and otherwise the way it goes. A new one faces down.
   */
  facing: Facing = "down";
  /** The solid scenery that stops the enemy; without it nothing does. */
  walls?: Walls;
  readonly def: EnemyDef;

  private readonly clock: Clock;
  private readonly behaviour: Behaviour;
  private readonly onDefeat: (enemyId: string) => void;

  private hpLeft: number;
  /** What the enemy did in the last update. */
  private action: Action = rest("idle");
  /** When the last hit took hit points; undefined before the first. */
  private lastHit?: number;
  /** When the run-off ends; undefined until the enemy is defeated. */
  private goneAt?: number;
  /** The clock time up to which the run-off has moved the enemy. */
  private ranUntil = 0;

  /**
   * An enemy of the kind def that stands at pos with all its hit points and
   * calls onDefeat with its id once, on its defeat. Throws, naming the enemy,
   * when newBehaviour cannot build its behaviour.
   */
  constructor(
    def: EnemyDef,
    pos: Vec,
    clock: Clock,
    onDefeat: (enemyId: string) => void,
  ) {
    this.def = def;
    this.pos = pos;
    this.clock = clock;
    this.behaviour = newBehaviour(def, clock);
    this.onDefeat = onDefeat;
    this.hpLeft = def.hp;
  }

  /** The hit points left. */
  get hp(): number {
    return this.hpLeft;
  }

  /** The phase of the last update; a defeated enemy is idle. */
  phase(): Phase {
    return this.action.phase;
  }

  /** The boxes that hurt the critter now; a defeated enemy has none. */
  hazards(): readonly Rect[] {
    return this.action.hazards;
  }

  /** The box of the enemy's sprite, its bottom centre at pos. */
  box(): Rect {
    return enemyBox(this.pos);
  }

  /** The part of the enemy that a swing must touch to hit it. */
  hurtBox(): Rect {
    return hurtBox(this.box());
  }

  /** Whether the enemy has no hit points left. */
  defeated(): boolean {
    return this.goneAt !== undefined;
  }

  /** Whether a defeated enemy has run off and should leave the map. */
  gone(): boolean {
    return this.goneAt !== undefined && reached(this.clock(), this.goneAt);
  }

  /**
   * How white the enemy is drawn: 1 for HIT_FLASH_SECONDS after a hit that took
   * hit points, and 0 otherwise.
   */
  flash(): number {
    const white =
      this.lastHit !== undefined &&
      !reached(this.clock(), this.lastHit + HIT_FLASH_SECONDS);
    return white ? 1 : 0;
  }

  /**
   * Takes damage off the hit points; losing the last one defeats the enemy.
   * Does nothing and returns false when damage is not positive, the enemy is
   * defeated already, or its behaviour cannot be hit in the phase of the last
   * update, such as a rolling pinecone that is not dizzy.
   */
  hit(damage: number): boolean {
    if (
      damage <= 0 ||
      this.defeated() ||
      this.behaviour.vulnerable?.(this.phase()) === false
    ) {
      return false;
    }
    const now = this.clock();
    this.lastHit = now;
    this.hpLeft = Math.max(0, this.hpLeft - damage);
    if (this.hpLeft === 0) {
      this.action = rest("idle");
      this.ranUntil = now;
      this.goneAt = now + RUN_OFF_SECONDS;
      this.onDefeat(this.def.id);
    }
    return true;
  }

  /**
   * Moves the enemy on to the clock's time, with the critter's feet at target:
   * a live enemy does what its behaviour says, a defeated one runs off. The
   * move slides along the walls and the feet never leave area. A behaviour
   * whose attack ends at a wall is told when either cuts its move short.
   */
  update(target: Vec, area: Rect): void {
    if (this.goneAt !== undefined) {
      const run = this.runOff(target, this.goneAt);
      this.facing = toward(this.facing, run);
      this.move(run, area);
      return;
    }
    const before = this.phase();
    this.action = this.behaviour.step(this.pos, target);
    const way = target.sub(this.pos);
    if (
      this.phase() === "telegraph" &&
      before !== "telegraph" &&
      !way.isZero()
    ) {
      this.facing = facingAlong(way);
    }
    this.facing = toward(this.facing, this.action.move);
    const wanted = this.action.move.len();
    const made = this.move(this.action.move, area).len();
    if (this.behaviour.blocked && made < wanted - BLOCK_SLACK) {
      this.action = this.behaviour.blocked();
    }
  }

  /** Shifts the enemy by the part of delta that it can go, and returns that. */
  private move(delta: Vec, area: Rect): Vec {
    const intended = area.clamp(this.pos.add(delta)).sub(this.pos);
    const made = this.walls?.slide(feetBox(this.pos), intended) ?? intended;
    this.pos = this.pos.add(made);
    return made;
  }

  /**
   * The run-off since the last update, straight away from target and never
   * beyond the time goneAt. A critter that stands exactly on the enemy sends it
   * to the right.
   */
  private runOff(target: Vec, goneAt: number): Vec {
    const until = Math.min(this.clock(), goneAt);
    const distance = RUN_OFF_SPEED * (until - this.ranUntil);
    this.ranUntil = until;
    const away = this.pos.sub(target);
    const dir = away.isZero() ? new Vec(1, 0) : away.normalized();
    return dir.scale(distance);
  }
}
