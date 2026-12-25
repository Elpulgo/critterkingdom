/** What the critters with a big head on a compact round body share. */
import type { Motion } from "../../rules/anim/character";
import { PALETTE, type PaletteColor } from "../palette";
import type {
  BoneDescription,
  CharacterActions,
  CharacterMotions,
} from "./characterModel";
import {
  ball,
  bothSides,
  ear,
  foot,
  groundShadow,
  type Piece,
  piece,
  type PieceColor,
  placed,
  star,
  type Triple,
} from "./kit";

/** The middle of the right eye on a head of the usual size. */
export const EYES: Triple = [0.23, 1.06, 0.4];

type Bones = Readonly<Record<string, BoneDescription>>;

/** Where the bones turn. Of a pair, it is the one on the viewer's right. */
export interface CritterJoints {
  readonly ear: Triple;
  readonly eyes: Triple;
  readonly tail: Triple;
  /** The middle of the sole. */
  readonly foot?: Triple;
}

/** The bones that every playable critter has. */
export function critterBones({
  ear,
  eyes: [, eyeHeight, eyeDepth],
  tail,
  foot: sole = [0.19, 0, 0.1],
}: CritterJoints): Bones {
  const face: BoneDescription = {
    pivot: [0, eyeHeight, eyeDepth],
    parent: "head",
  };
  return {
    ground: { pivot: [0, 0, 0] },
    // It points away from the viewer, so it wags from side to side.
    tail: { pivot: tail, turnAxis: [0, -1, 0] },
    body: { pivot: [0, 0.06, 0] },
    foot_left: { pivot: mirrored(sole) },
    foot_right: { pivot: sole },
    head: { pivot: [0, 0.6, 0] },
    ear_left: { pivot: mirrored(ear), parent: "head" },
    ear_right: { pivot: ear, parent: "head" },
    eyes: face,
    eyes_happy: face,
  };
}

/** A motion of these bones. What is left out is 0, as in a rig. */
export function motion(
  kind: Motion["kind"],
  parts: Motion["parts"],
  values: Partial<Motion>,
): Motion {
  return { size: 0, period: 0, phase: 0, duration: 0, ...values, kind, parts };
}

/**
 * How a critter with the bones above moves if it has no rig: as the fox does by
 * its rig, but without wagging its tail. The ears, the eyes and the like rise
 * with the head they hang on.
 */
export const CRITTER_MOTIONS: CharacterMotions = {
  idle: [
    motion("breathe", ["body"], { size: 0.06, period: 2.4 }),
    motion("blink", ["eyes"], { period: 4, duration: 0.15 }),
  ],
  walk: [
    motion("bob", ["body", "head", "tail"], { size: 1, period: 0.3 }),
    motion("patter", ["foot_left"], { size: 1, period: 0.3 }),
    motion("patter", ["foot_right"], { size: 1, period: 0.3, phase: 0.5 }),
    motion("wiggle", ["ear_left", "ear_right"], { size: 5, period: 0.6 }),
  ],
};

/**
 * How a critter with the bones above swings, gets hurt and naps if its rig does
 * not say: as the fox does by its rig. What hangs on the head moves with it.
 */
export const CRITTER_ACTIONS: CharacterActions = {
  swing: [motion("lean", ["body", "head"], { size: 10, period: 0.25 })],
  hurt: [
    motion("squash", ["body", "head"], { size: 0.2, period: 0.2 }),
    motion("flash", ["body", "head"], { period: 0.2 }),
  ],
  nap: [
    motion("flatten", ["body", "head", "tail"], { size: 0.3 }),
    motion("flatten", ["eyes"], { size: 0.9 }),
  ],
};

/** The point on the other side of the character. */
export function mirrored([x, y, z]: Triple): Triple {
  return [-x, y, z];
}

/**
 * The foot bone of a leg on four legs, of which two diagonal ones lift at once,
 * as in a trot. The point is where the leg stands.
 */
export function trotFoot([x, , z]: Triple): "foot_left" | "foot_right" {
  return x < 0 === z > 0 ? "foot_left" : "foot_right";
}

/** The ground shadow, and a round body with two feet and maybe a belly. */
export function roundBody(
  belly: PaletteColor | undefined,
  feet: PieceColor,
  fur: PieceColor = "fur",
): Piece[] {
  return [
    groundShadow("ground", 0.6, 0.5),
    piece("body", ball(2, [0.34, 0.32, 0.3], [0, 0.36, 0]), fur),
    ...(belly === undefined
      ? []
      : [piece("body", ball(1, [0.2, 0.2, 0.1], [0, 0.35, 0.22]), belly)]),
    ...bothSides((side, x) => [
      foot(`foot_${side}`, [x * 0.19, 0.07, 0.12], feet),
    ]),
  ];
}

/** The big round head. */
export function roundHead(
  radii: Triple = [0.53, 0.44, 0.46],
  fur: PieceColor = "fur",
  detail = 3,
): Piece {
  return piece("head", ball(detail, radii, [0, 1, 0]), fur);
}

/**
 * A muzzle with a nose, for a head of the usual size. They move with the head,
 * unless the rig names them as parts of their own.
 */
export function muzzle(
  color: PaletteColor,
  nose: PaletteColor = PALETTE.cocoa,
  [muzzleBone, noseBone] = ["head", "head"],
): Piece[] {
  return [
    piece(muzzleBone, ball(1, [0.3, 0.17, 0.24], [0, 0.86, 0.36]), color),
    piece(noseBone, ball(0, [0.07, 0.05, 0.05], [0, 0.95, 0.58]), nose),
  ];
}

/**
 * Two ears with blunt tips that lean outwards by some degrees. The point is the
 * foot of the one on the viewer's right.
 */
export function pointedEars(
  at: Triple,
  inside: PaletteColor,
  lean: number,
  scale?: Triple,
): Piece[] {
  return bothSides((side, x) =>
    ear(`ear_${side}`, {
      at: x < 0 ? mirrored(at) : at,
      color: "fur",
      inside,
      lean: x * -lean,
      scale,
    }),
  );
}

/**
 * Two round ears, in another colour on the inside. The point is the middle of the
 * one on the viewer's right.
 */
export function roundEars(
  [right, y, z]: Triple,
  color: PieceColor,
  inside: PaletteColor,
  size = 1,
): Piece[] {
  const scaled = (radii: Triple): Triple => [
    radii[0] * size,
    radii[1] * size,
    radii[2] * size,
  ];
  return bothSides((side, x) => [
    piece(
      `ear_${side}`,
      ball(1, scaled([0.14, 0.14, 0.08]), [x * right, y, z]),
      color,
    ),
    piece(
      `ear_${side}`,
      ball(0, scaled([0.08, 0.08, 0.05]), [x * right, y, z + 0.06 * size]),
      inside,
    ),
  ]);
}

/**
 * A hedgehog's rings of spines, one behind the other from the face down the back,
 * on a bone of their own.
 */
export function spines(color: PaletteColor): Piece[] {
  const rings = [
    [15, 0.72, 1.02, -0.04, -8],
    [13, 0.64, 0.95, -0.18, -20],
    [11, 0.54, 0.84, -0.31, -34],
    [8, 0.42, 0.68, -0.4, -52],
  ] as const;
  return rings.map(([points, radius, y, z, back]) =>
    piece(
      "spines",
      placed(star(points, radius, radius * 0.78, 0.5), [0, y, z], {
        turn: [back, 0, 0],
      }),
      color,
    ),
  );
}
