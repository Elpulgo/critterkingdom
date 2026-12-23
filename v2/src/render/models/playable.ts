/** The critters a player can be, with the proportions of their sprites. */
import { PALETTE } from "../palette";
import type { CharacterDescription } from "./characterModel";
import {
  critterBones,
  muzzle,
  pointedEars,
  roundBody,
  roundHead,
} from "./critter";
import {
  ball,
  bothSides,
  capsule,
  eyes,
  piece,
  placed,
  tail,
  type Triple,
} from "./kit";

/** The middle of the right eye on a head of the usual size. */
const EYES: Triple = [0.23, 1.06, 0.4];

const FOX_TAIL: Triple = [0.08, 0.28, -0.2];
const FOX_EAR: Triple = [0.28, 1.12, -0.02];

export const FOX: CharacterDescription = {
  id: "fox",
  bones: {
    ...critterBones({ ear: FOX_EAR, eyes: EYES, tail: FOX_TAIL }),
    muzzle: { pivot: [0, 0.86, 0.4], parent: "head" },
    nose: { pivot: [0, 0.94, 0.62], parent: "head" },
  },
  pieces: () => [
    ...roundBody(PALETTE.cream, "furDetail"),
    ...tail("tail", {
      at: FOX_TAIL,
      color: "fur",
      tip: PALETTE.cream,
      up: 30,
      aside: 50,
    }),
    roundHead(),
    ...pointedEars(FOX_EAR, PALETTE.blossomPink, 8),
    ...muzzle(PALETTE.cream, PALETTE.cocoa, ["muzzle", "nose"]),
    ...eyes(EYES),
  ],
};

const BUNNY_TAIL: Triple = [0, 0.3, -0.32];
const BUNNY_EAR: Triple = [0.19, 1.3, -0.02];

export const BUNNY: CharacterDescription = {
  id: "bunny",
  bones: critterBones({ ear: BUNNY_EAR, eyes: EYES, tail: BUNNY_TAIL }),
  pieces: () => [
    ...roundBody(PALETTE.white, PALETTE.white),
    piece("tail", ball(1, [0.15, 0.15, 0.13], BUNNY_TAIL), PALETTE.white),
    roundHead(),
    ...bothSides((side, x) => {
      const [, y, z] = BUNNY_EAR;
      const upright = { turn: [0, 0, x * -10], scale: [1, 1, 0.6] } as const;
      const at: Triple = [x * 0.24, y + 0.26, z];
      const inside: Triple = [x * 0.24, y + 0.27, z + 0.045];
      return [
        piece(`ear_${side}`, placed(capsule(0.14, 0.46), at, upright), "fur"),
        piece(
          `ear_${side}`,
          placed(capsule(0.08, 0.36), inside, upright),
          PALETTE.blossomPink,
        ),
      ];
    }),
    ...muzzle(PALETTE.white, PALETTE.blossomPink),
    ...eyes(EYES),
  ],
};
