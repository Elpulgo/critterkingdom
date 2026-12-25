import { bossBox, still } from "../combat/bossScript";
import type { BossAction, BossScript } from "../combat/bossScript";
import { hurtBox } from "../combat/boxes";
import {
  BRISTLECONE_SIZE,
  BRISTLECONE_STARS,
  BristleconeScript,
} from "../combat/bristlecone";
import { CRAB_SIZE, CRAB_STARS, CrabScript } from "../combat/crankyCrab";
import type { Preset } from "../combat/enemies";
import { GRUB_SIZE, GRUB_STARS, GrubScript } from "../combat/grub";
import type { Clock } from "../combat/health";
import {
  QUEEN_SIZE,
  QUEEN_STARS,
  QueenScript,
} from "../combat/queenGrumblebee";
import { Rect, Vec } from "../geom/geom";
import { BLOCK_SLACK, cutShort, type Walls } from "./body";

/**
 * Where a boss is in its story:
 *
 * - fighting: has stars left and runs its phase script
 * - hungry: has lost its last star, or was calmed, and waits for a berry
 * - friend: has been fed
 */
export type BossState = "fighting" | "hungry" | "friend";

/** What sets one boss apart from the others. */
export interface BossKind {
  /** The width and height of its sprite box, in world units. */
  readonly size: number;
  /**
   * Half the width of the box it collides with, in world units. The box is the
   * lower middle of the sprite, so the body may overlap the top of a wall a
   * little, but a move stops where the boss visibly bumps into one.
   */
  readonly feetHalfWidth: number;
  /** The height of the box it collides with, in world units. */
  readonly feetHeight: number;
  /** How many stars it starts with; each hit that lands takes one. */
  readonly stars: number;
  /** The one stage of its script in which it can be hit. */
  readonly vulnerableStage: string;
  /**
   * The one stage of its script in which it throws something. In every other stage
   * its hazards are its own body.
   */
  readonly throwStage: string;
  /**
   * Whether a wall or the map's edge ended its move, by the move it wanted and
   * the one it made.
   */
  readonly blocked: (wanted: Vec, made: Vec) => boolean;
  readonly newScript: (clock: Clock, preset: Preset) => BossScript;
}

/** Every boss, by the id that a map's boss marker and bosses.json name it with. */
export const BOSS_KINDS: ReadonlyMap<string, BossKind> = new Map([
  [
    "grumbling_grub",
    {
      size: GRUB_SIZE,
      feetHalfWidth: 0.75,
      feetHeight: 0.75,
      stars: GRUB_STARS,
      vulnerableStage: "sulk",
      throwStage: "spit",
      blocked: cutShort,
      newScript: (clock, preset) => new GrubScript(clock, preset),
    },
  ],
  [
    "bristlecone",
    {
      size: BRISTLECONE_SIZE,
      feetHalfWidth: 1.125,
      feetHeight: 1.125,
      stars: BRISTLECONE_STARS,
      vulnerableStage: "dizzy",
      throwStage: "shed",
      blocked: rollBlocked,
      newScript: (clock, preset) => new BristleconeScript(clock, preset),
    },
  ],
  [
    "cranky_crab",
    {
      size: CRAB_SIZE,
      feetHalfWidth: 1.25,
      feetHeight: 1.25,
      stars: CRAB_STARS,
      vulnerableStage: "tired",
      throwStage: "bubble_spit",
      blocked: cutShort,
      newScript: (clock, preset) => new CrabScript(clock, preset),
    },
  ],
  [
    "queen_grumblebee",
    {
      size: QUEEN_SIZE,
      feetHalfWidth: 1.25,
      feetHeight: 1.25,
      stars: QUEEN_STARS,
      vulnerableStage: "rest",
      throwStage: "spit",
      blocked: cutShort,
      newScript: (clock, preset) => new QueenScript(clock, preset),
    },
  ],
] satisfies [string, BossKind][]);

/**
 * The boss with this id, in state, with its feet at pos. On Little Explorer a
 * fighting boss moves and throws slower; its stars and stage times are the same.
 * Undefined when no boss has the id.
 */
export function spawnBoss(
  id: string,
  state: BossState,
  pos: Vec,
  clock: Clock,
  preset: Preset,
): Boss | undefined {
  const kind = BOSS_KINDS.get(id);
  return kind && new Boss(kind, state, pos, clock, preset);
}

/**
 * A boss on the map: where it stands, its row of stars, its phase script, and
 * the ending in which it gets hungry and is fed into a friend.
 */
export class Boss {
  /** What sets it apart from the other bosses. */
  readonly kind: BossKind;
  /** Where the boss's feet touch the ground, in world units. */
  pos: Vec;
  /** The solid scenery that stops the boss; without it nothing does. */
  walls?: Walls;

  private state: BossState;
  private starsLeft: number;
  /** Only a fighting boss has one. */
  private script?: BossScript;
  /** What the boss did in the last update. */
  private action: BossAction = still("idle");

  constructor(
    kind: BossKind,
    state: BossState,
    pos: Vec,
    clock: Clock,
    preset: Preset,
  ) {
    this.kind = kind;
    this.state = state;
    this.pos = pos;
    const fighting = state === "fighting";
    this.starsLeft = fighting ? kind.stars : 0;
    this.script = fighting ? kind.newScript(clock, preset) : undefined;
  }

  /** The stars left in its row; a hungry boss and a friend have none. */
  stars(): number {
    return this.starsLeft;
  }

  /** Whether the boss has no stars left and waits for a berry. */
  hungry(): boolean {
    return this.state === "hungry";
  }

  /** Whether the boss has been fed. */
  friend(): boolean {
    return this.state === "friend";
  }

  /** The script's stage in the last update; a hungry boss or a friend is idle. */
  stage(): string {
    return this.action.stage;
  }

  /** The boxes that hurt the critter now; a hungry boss or a friend has none. */
  hazards(): readonly Rect[] {
    return this.action.hazards;
  }

  /** Those of the hazards that the boss has thrown, without its own body. */
  thrown(): readonly Rect[] {
    return this.stage() === this.kind.throwStage ? this.hazards() : [];
  }

  /** The box of the boss's sprite, its bottom centre at pos. */
  box(): Rect {
    return bossBox(this.pos, this.kind.size);
  }

  /** The part of the boss that a swing must touch to hit it. */
  hurtBox(): Rect {
    return hurtBox(this.box());
  }

  /**
   * Takes one star, whatever the damage. A hit that leaves stars ends the
   * vulnerable stage, so the next one lands a round later at the earliest; the
   * hit that takes the last star makes the boss hungry. Does nothing and returns
   * false when damage is not positive, when the boss is hungry or a friend, and
   * in every stage but its vulnerable one.
   */
  hit(damage: number): boolean {
    if (damage <= 0 || !this.script?.vulnerable()) {
      return false;
    }
    this.starsLeft--;
    if (this.starsLeft > 0) {
      this.script.wake();
      return true;
    }
    this.calm();
    return true;
  }

  /**
   * Makes a fighting boss hungry where it stands, whatever its stage and however
   * many stars it has left. Does nothing to a hungry boss or a friend.
   */
  calm(): void {
    if (!this.script) {
      return;
    }
    this.state = "hungry";
    this.starsLeft = 0;
    this.script = undefined;
    this.action = still("idle");
  }

  /**
   * Makes a hungry boss a friend. Does nothing and returns false when it is not
   * hungry, so each boss is befriended only once.
   */
  feed(): boolean {
    if (!this.hungry()) {
      return false;
    }
    this.state = "friend";
    return true;
  }

  /**
   * Moves the boss on to the clock's time, with the critter's feet at target.
   * The move slides along the walls and the feet never leave area; the script is
   * told when either blocks it. A hungry boss and a friend do nothing.
   */
  update(target: Vec, area: Rect): void {
    if (!this.script) {
      return;
    }
    this.action = this.script.step(this.pos, target);
    const wanted = this.action.move;
    const inArea = area.clamp(this.pos.add(wanted)).sub(this.pos);
    const box = bossFeetBox(this.kind, this.pos);
    const made = this.walls?.slide(box, inArea) ?? inArea;
    this.pos = this.pos.add(made);
    if (this.kind.blocked(wanted, made)) {
      this.action = this.script.blocked();
    }
  }
}

/** The box that a boss of this kind collides with when its feet are at pos. */
export function bossFeetBox(
  { feetHalfWidth, feetHeight }: BossKind,
  pos: Vec,
): Rect {
  return new Rect(
    new Vec(pos.x - feetHalfWidth, pos.y - feetHeight),
    new Vec(pos.x + feetHalfWidth, pos.y),
  );
}

/**
 * The least part of a roll step's length that must be made along the roll's own
 * direction for the roll to go on.
 */
const ROLL_PROGRESS = 0.5;

/**
 * Whether the Bristlecone's roll bumped into something, and did not just slide
 * along it. Either of two things makes it a bump:
 *
 * - less than ROLL_PROGRESS of the step was made along the roll, as in a corner
 * - only one axis was cut short, and it is the one the roll mostly goes along, as
 *   when it meets a wall head-on
 *
 * So a Bristlecone that already touches a wall can still roll along it.
 */
function rollBlocked(wanted: Vec, made: Vec): boolean {
  const length = wanted.len();
  if (length === 0) {
    return false;
  }
  const dir = wanted.normalized();
  if (made.x * dir.x + made.y * dir.y < length * ROLL_PROGRESS) {
    return true;
  }
  const alongX = Math.abs(wanted.x);
  const alongY = Math.abs(wanted.y);
  const cutX = Math.abs(made.x) < alongX - BLOCK_SLACK;
  const cutY = Math.abs(made.y) < alongY - BLOCK_SLACK;
  return cutX !== cutY && (cutX ? alongX > alongY : alongY > alongX);
}
