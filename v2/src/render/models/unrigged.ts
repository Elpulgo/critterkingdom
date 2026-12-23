/** What the characters without a rig share: the wild critters, enemies and bosses. */
import type { PaletteColor } from "../palette";
import type {
  BoneDescription,
  CharacterDescription,
  CharacterMotions,
} from "./characterModel";
import { mirrored, motion } from "./critter";
import {
  ball,
  bothSides,
  drop,
  type Piece,
  piece,
  placed,
  type Triple,
  tube,
} from "./kit";

/** Where the bones turn. Of a pair, it is the one on the viewer's right. */
export interface UnriggedJoints {
  /** The middle of the eye. */
  readonly eyes: Triple;
  /** Left out if there is no head but the body itself, which then has the face. */
  readonly neck?: Triple;
  /** The middle of the body, if the character flies. */
  readonly body?: Triple;
  /** The middle of the sole, if it has feet that it lifts. */
  readonly foot?: Triple;
  /** Where the wing leaves the body, if it has wings. */
  readonly wing?: Triple;
  /** Whether it has the `brows` and the `grumpyMouth` of the kit. */
  readonly grumpy?: boolean;
}

/**
 * A character without a rig. Standing it breathes and blinks, and walking it bobs
 * and patters. One with wings flaps them, and one without feet or wings stretches
 * and shrinks as it creeps.
 */
export function unriggedCharacter(
  id: string,
  joints: UnriggedJoints,
  pieces: () => Piece[],
): CharacterDescription {
  return {
    id,
    bones: bonesOf(joints),
    motions: motionsOf(joints),
    pieces,
  };
}

function bonesOf({
  eyes: [, eyeHeight, eyeDepth],
  neck,
  body = [0, 0.03, 0],
  foot,
  wing,
  grumpy,
}: UnriggedJoints): CharacterDescription["bones"] {
  const face: BoneDescription = {
    pivot: [0, eyeHeight, eyeDepth],
    parent: "head",
  };
  return {
    ground: { pivot: [0, 0, 0] },
    body: { pivot: body },
    head: neck ? { pivot: neck } : { pivot: [0, eyeHeight, 0], parent: "body" },
    eyes: face,
    eyes_happy: face,
    ...(grumpy && { brows: face, mouth: face, mouth_happy: face }),
    ...(foot && {
      foot_left: { pivot: mirrored(foot) },
      foot_right: { pivot: foot },
    }),
    // Opposite axes, so that the wings go up and down together.
    ...(wing && {
      wing_left: { pivot: mirrored(wing), parent: "body" },
      wing_right: { pivot: wing, parent: "body", turnAxis: [0, 0, -1] },
    }),
  };
}

function motionsOf({ foot, wing }: UnriggedJoints): CharacterMotions {
  const wings = ["wing_left", "wing_right"];
  return {
    idle: [
      motion("breathe", ["body"], { size: 0.06, period: 2.4 }),
      motion("blink", ["eyes"], { period: 4, duration: 0.15 }),
      ...(wing ? [motion("wiggle", wings, { size: 8, period: 0.4 })] : []),
    ],
    walk: [
      foot || wing
        ? motion("bob", ["body", "head"], { size: 1, period: 0.3 })
        : motion("breathe", ["body"], { size: 0.1, period: 0.6 }),
      ...(foot
        ? [
            motion("patter", ["foot_left"], { size: 1, period: 0.3 }),
            motion("patter", ["foot_right"], {
              size: 1,
              period: 0.3,
              phase: 0.5,
            }),
          ]
        : []),
      ...(wing ? [motion("wiggle", wings, { size: 16, period: 0.2 })] : []),
    ],
  };
}

/** How the wings of a pair lie, in degrees. */
interface WingPlacing {
  /** From straight up to the side. */
  readonly out: number;
  /** From upright to flat, with the tips to the back. */
  readonly back: number;
}

/**
 * A pair of flat wings, which are round at the end and pointed where they leave
 * the body. The point is where the one on the viewer's right does.
 */
export function wings(
  at: Triple,
  radius: number,
  length: number,
  color: PaletteColor,
  { out, back }: WingPlacing,
): Piece[] {
  return bothSides((side, x) => {
    const wing = drop(radius, length, 0.18)
      .rotateX(Math.PI)
      .translate(0, length, 0)
      .rotateZ((-x * out * Math.PI) / 180);
    return [
      piece(
        `wing_${side}`,
        placed(wing, x < 0 ? mirrored(at) : at, { turn: [-back, 0, 0] }),
        color,
      ),
    ];
  });
}

/** Two feelers with a knob at the end, which lean outwards by some degrees. */
export function feelers(
  at: Triple,
  length: number,
  lean: number,
  color: PaletteColor,
  knob: PaletteColor = color,
): Piece[] {
  return bothSides((_, x) => {
    const place = (part: Piece): Piece => ({
      ...part,
      geometry: placed(part.geometry, x < 0 ? mirrored(at) : at, {
        turn: [0, 0, x * -lean],
      }),
    });
    return [
      place(piece("head", tube(0.022, 0.018, length, 4), color)),
      place(piece("head", ball(0, [0.05, 0.05, 0.05], [0, length, 0]), knob)),
    ];
  });
}

/** Balls of one size and colour at these points, for spots and the like. */
export function spots(
  bone: string,
  color: PaletteColor,
  radii: Triple,
  points: readonly Triple[],
): Piece[] {
  return points.map((point) => piece(bone, ball(0, radii, point), color));
}

/** The points and the ones on the other side of the character. */
export function onBothSides(...points: readonly Triple[]): Triple[] {
  return points.flatMap((point) => [mirrored(point), point]);
}

/** The feet of a character with two. The point is the middle of the right one. */
export function feet(at: Triple, radii: Triple, color: PaletteColor): Piece[] {
  return bothSides((side, x) => [
    piece(`foot_${side}`, ball(0, radii, x < 0 ? mirrored(at) : at), color),
  ]);
}
