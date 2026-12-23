/** What the critters with a big head on a compact round body share. */
import { PALETTE, type PaletteColor } from "../palette";
import type { BoneDescription } from "./characterModel";
import {
  ball,
  bothSides,
  ear,
  foot,
  groundShadow,
  type Piece,
  piece,
  type PieceColor,
  type Triple,
} from "./kit";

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

/** The point on the other side of the character. */
export function mirrored([x, y, z]: Triple): Triple {
  return [-x, y, z];
}

/** The ground shadow, and a round body with a belly and two feet. */
export function roundBody(belly: PaletteColor, feet: PieceColor): Piece[] {
  return [
    groundShadow("ground", 0.6, 0.5),
    piece("body", ball(2, [0.34, 0.32, 0.3], [0, 0.36, 0]), "fur"),
    piece("body", ball(1, [0.2, 0.2, 0.1], [0, 0.35, 0.22]), belly),
    ...bothSides((side, x) => [
      foot(`foot_${side}`, [x * 0.19, 0.07, 0.12], feet),
    ]),
  ];
}

/** The big round head. */
export function roundHead(radii: Triple = [0.53, 0.44, 0.46]): Piece {
  return piece("head", ball(3, radii, [0, 1, 0]), "fur");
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
