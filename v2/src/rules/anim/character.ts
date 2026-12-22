import { Fields } from "../content/fields";
import type { Layout } from "./layout";

/**
 * One of the shared motions every character can use. The motions are code;
 * which parts they move, how much and how fast is data.
 *
 * - breathe: squashes its parts about their pivots, taller and thinner, then
 *   shorter and wider
 * - blink: closes its parts for the last seconds of each period
 * - bob: lifts its parts smoothly once per period
 * - patter: lifts its parts during the first half of each period and leaves
 *   them on the ground for the second half
 * - wiggle: turns its parts about their pivots, each way
 * - lean: turns its parts about their pivots once and back
 * - squash: makes its parts shorter and wider once and back
 * - flash: turns its parts white for the first half of each period
 * - flatten: keeps its parts squashed for as long as it plays, for lying down
 *   and closed eyes
 */
export type MotionKind = (typeof MOTION_KINDS)[number];

const MOTION_KINDS = [
  "breathe",
  "blink",
  "bob",
  "patter",
  "wiggle",
  "lean",
  "squash",
  "flash",
  "flatten",
] as const;

/** One shared motion as a character's data picks it. */
export interface Motion {
  readonly kind: MotionKind;
  /**
   * The names of the parts the motion moves, in every view that has them. No
   * parts means the whole character.
   */
  readonly parts: readonly string[];
  /**
   * How much the motion moves: a scale fraction for breathe, squash and
   * flatten, world pixels for bob and patter, degrees for wiggle and lean.
   * Blink and flash ignore it.
   */
  readonly size: number;
  /**
   * The length of one cycle in seconds, always positive except for flatten,
   * which ignores it.
   */
  readonly period: number;
  /** Shifts the cycle by a fraction of a period. */
  readonly phase: number;
  /**
   * How many seconds a blink keeps its parts closed at the end of each period:
   * positive and shorter than the period. Only blink uses it.
   */
  readonly duration: number;
}

/** Shared motions that play together; an empty one moves nothing. */
export type Animation = readonly Motion[];

const ANIMATION_NAMES = ["idle", "walk", "swing", "hurt", "nap"] as const;
type AnimationName = (typeof ANIMATION_NAMES)[number];

/**
 * Everything needed to pose a critter: its parts, from its part sheet, and its
 * animations, from its rig. A new critter is a new pair of data files, not new
 * code. Swing, hurt and nap are for fights and naps and are empty for a
 * character whose rig lacks them.
 */
export interface Character extends Readonly<Record<AnimationName, Animation>> {
  /** The part sheet the rig names, such as "critters/fox". */
  readonly sprite: string;
  readonly layout: Layout;
}

/**
 * Reads a character from a parsed rigs/<id>.json and joins it with its part
 * layout. Throws on a missing idle or walk animation, an unknown animation or
 * motion, a period that is not positive (flatten needs none), a blink whose
 * duration is not positive and shorter than its period, a part that no view of
 * the layout has and a field of the wrong JSON type.
 */
export function parseCharacter(layout: Layout, json: unknown): Character {
  const fields = new Fields(json, "character data");
  const sprite = fields.text("sprite");
  const animations = fields.object("animations");
  const names = animations.names();

  const unknownName = names.find((name) => !isAnimationName(name));
  if (unknownName !== undefined) {
    throw new Error(`character data: unknown animation "${unknownName}"`);
  }
  for (const name of ["idle", "walk"]) {
    if (!names.includes(name)) {
      throw new Error(`character data has no ${name} animation`);
    }
  }

  const read = (name: AnimationName): Animation =>
    animations.objects(name).map((motion, index) => {
      const owner = `character data: ${name} motion ${index + 1}`;
      return readMotion(motion, layout, owner);
    });
  return {
    sprite,
    layout,
    idle: read("idle"),
    walk: read("walk"),
    swing: read("swing"),
    hurt: read("hurt"),
    nap: read("nap"),
  };
}

/**
 * A character that has a part sheet but no rig, such as a villager. All its
 * animations are empty, so it holds its rest pose.
 */
export function staticCharacter(sprite: string, layout: Layout): Character {
  return {
    sprite,
    layout,
    idle: [],
    walk: [],
    swing: [],
    hurt: [],
    nap: [],
  };
}

function readMotion(fields: Fields, layout: Layout, owner: string): Motion {
  const kind = fields.text("motion");
  const values = {
    parts: fields.texts("parts"),
    size: fields.number("size"),
    period: fields.number("period"),
    phase: fields.number("phase"),
    duration: fields.number("duration"),
  };

  if (!isMotionKind(kind)) {
    throw new Error(`${owner}: unknown motion "${kind}"`);
  }
  const motion: Motion = { kind, ...values };
  const problem = problemWith(motion, layout);
  if (problem) {
    throw new Error(`${owner}: ${problem}`);
  }
  return motion;
}

/** The first rule the motion breaks; undefined when it breaks none. */
function problemWith(
  { kind, parts, period, duration }: Motion,
  layout: Layout,
): string | undefined {
  if (kind !== "flatten" && period <= 0) {
    return `${kind} period ${period} is not positive`;
  }
  if (kind === "blink" && (duration <= 0 || duration >= period)) {
    return `blink duration ${duration} is not positive and shorter than its period ${period}`;
  }
  const missing = parts.find((part) => !layout.hasPart(part));
  return missing === undefined
    ? undefined
    : `${kind} names part "${missing}", which no view has`;
}

function isAnimationName(text: string): text is AnimationName {
  return (ANIMATION_NAMES as readonly string[]).includes(text);
}

function isMotionKind(text: string): text is MotionKind {
  return (MOTION_KINDS as readonly string[]).includes(text);
}
