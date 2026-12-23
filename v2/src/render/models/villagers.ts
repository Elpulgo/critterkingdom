/** The villagers, with the proportions and the colours of their sprites. */
import { PALETTE } from "../palette";
import type { CharacterDescription } from "./characterModel";
import {
  CRITTER_MOTIONS,
  critterBones,
  EYES,
  muzzle,
  roundBody,
  roundEars,
  roundHead,
  spines,
} from "./critter";
import {
  ball,
  bothSides,
  capsule,
  cheeks,
  cone,
  dome,
  drop,
  eyes,
  piece,
  placed,
  ring,
  star,
  type Triple,
  tube,
} from "./kit";

const OWL_TAIL: Triple = [0, 0.26, -0.26];
const OWL_TUFT: Triple = [0.34, 1.26, 0];

export const MAYOR_OWL: CharacterDescription = {
  id: "mayor_owl",
  bones: critterBones({ ear: OWL_TUFT, eyes: EYES, tail: OWL_TAIL }),
  motions: CRITTER_MOTIONS,
  pieces: () => [
    ...roundBody(PALETTE.cream, PALETTE.marigold, PALETTE.warmTaupe),
    // The mayor's sash, from a shoulder to the other hip, with a medal on it.
    piece(
      "body",
      placed(tube(0.37, 0.37, 0.11, 10), [-0.04, 0.33, 0], {
        turn: [0, 0, -38],
        scale: [1, 1, 0.92],
      }),
      PALETTE.sunnyYellow,
    ),
    piece(
      "body",
      ball(0, [0.07, 0.07, 0.04], [0, 0.38, 0.35]),
      PALETTE.marigold,
    ),
    // Three tail feathers.
    ...[-1, 0, 1].map((x) =>
      piece(
        "tail",
        placed(drop(0.1, 0.4, 0.5), OWL_TAIL, { turn: [-125, x * 28, 0] }),
        PALETTE.barkBrown,
      ),
    ),
    roundHead(undefined, PALETTE.warmTaupe),
    ...bothSides((side, x) => {
      const [tuftX, tuftY, tuftZ] = OWL_TUFT;
      const [eyeX, eyeY, eyeZ] = EYES;
      const aside: Triple = [0, x * 20, 0];
      return [
        piece(
          `ear_${side}`,
          placed(cone(0.16, 0.42, 0.6), [x * tuftX, tuftY, tuftZ], {
            turn: [0, 0, x * -14],
          }),
          PALETTE.warmTaupe,
        ),
        // A light disc around the eye, and a glass of the mayor's glasses.
        piece(
          "head",
          placed(star(6, 0.2, 0.19, 0.1), [x * eyeX, eyeY, eyeZ - 0.03], {
            turn: aside,
          }),
          PALETTE.cream,
        ),
        piece(
          "head",
          placed(ring(0.18, 0.045, 10), [x * eyeX, eyeY, eyeZ + 0.03], {
            turn: aside,
          }),
          PALETTE.cocoa,
        ),
      ];
    }),
    // The bridge of the glasses.
    piece("head", ball(0, [0.07, 0.025, 0.025], [0, 1.1, 0.49]), PALETTE.cocoa),
    // The beak.
    piece(
      "head",
      placed(cone(0.08, 0.2, 1), [0, 0.98, 0.44], { turn: [150, 0, 0] }),
      PALETTE.marigold,
    ),
    ...cheeks([0.34, 0.84, 0.33]),
    ...eyes(EYES),
  ],
};

const BADGER_TAIL: Triple = [0, 0.18, -0.3];
const BADGER_EAR: Triple = [0.44, 1.27, 0];

export const BAKER_BADGER: CharacterDescription = {
  id: "baker_badger",
  bones: critterBones({ ear: BADGER_EAR, eyes: EYES, tail: BADGER_TAIL }),
  motions: CRITTER_MOTIONS,
  pieces: () => [
    ...roundBody(undefined, PALETTE.duskIndigo, PALETTE.slateBlue),
    // The apron, tied with a bow at the back.
    piece("body", ball(1, [0.27, 0.26, 0.1], [0, 0.34, 0.25]), PALETTE.white),
    piece(
      "body",
      tube(0.36, 0.36, 0.06, 10).scale(1, 1, 0.92).translate(0, 0.36, 0),
      PALETTE.white,
    ),
    ...[-0.09, 0.09].map((x) =>
      piece(
        "body",
        ball(0, [0.1, 0.07, 0.04], [x, 0.39, -0.34]),
        PALETTE.white,
      ),
    ),
    piece("tail", ball(0, [0.12, 0.1, 0.16], BADGER_TAIL), PALETTE.coolGrey),
    roundHead(undefined, PALETTE.slateBlue, 2),
    ...roundEars(BADGER_EAR, PALETTE.slateBlue, PALETTE.white),
    // The stripe from the forehead to the nose.
    piece("head", ball(1, [0.14, 0.38, 0.4], [0, 1.08, 0.1]), PALETTE.white),
    // The chef's hat.
    piece(
      "head",
      placed(tube(0.31, 0.33, 0.2, 9), [0, 1.33, -0.06], { turn: [-10, 0, 0] }),
      PALETTE.paleSlate,
    ),
    piece("head", ball(1, [0.36, 0.26, 0.36], [0, 1.64, -0.08]), PALETTE.white),
    ...[-0.24, 0.24].map((x) =>
      piece(
        "head",
        ball(0, [0.27, 0.21, 0.3], [x, 1.57, -0.08]),
        PALETTE.white,
      ),
    ),
    ...muzzle(PALETTE.white),
    ...eyes(EYES),
  ],
};

const BEAVER_TAIL: Triple = [0.06, 0.18, -0.26];
const BEAVER_EAR: Triple = [0.52, 1.08, -0.02];

export const BEAVER_WOODCUTTER: CharacterDescription = {
  id: "beaver_woodcutter",
  bones: critterBones({ ear: BEAVER_EAR, eyes: EYES, tail: BEAVER_TAIL }),
  motions: CRITTER_MOTIONS,
  pieces: () => [
    ...roundBody(PALETTE.woodBrown, PALETTE.slateBlue, PALETTE.barkBrown),
    // An open vest: it reaches around the body, but not over the belly.
    piece(
      "body",
      ball(1, [0.41, 0.32, 0.35], [0, 0.39, -0.08]),
      PALETTE.leafGreen,
    ),
    // The flat tail, like a paddle.
    piece(
      "tail",
      placed(ball(1, [0.19, 0.055, 0.33], [0, 0, -0.3]), BEAVER_TAIL, {
        turn: [12, -45, 0],
      }),
      PALETTE.slateBlue,
    ),
    roundHead(undefined, PALETTE.barkBrown, 2),
    ...roundEars(BEAVER_EAR, PALETTE.barkBrown, PALETTE.woodBrown),
    // The woolly hat, far enough back to leave the eyes free.
    ...[
      piece("head", dome(0.52, 0.42, 10), PALETTE.poppyRed),
      piece("head", tube(0.54, 0.53, 0.1, 10), PALETTE.berryCrimson),
      piece("head", ball(1, [0.12, 0.12, 0.12], [0, 0.46, 0]), PALETTE.white),
    ].map((part) => ({
      ...part,
      geometry: placed(part.geometry, [0, 1.17, -0.06], {
        turn: [-18, 0, 0],
        scale: [1, 1, 0.86],
      }),
    })),
    ...muzzle(PALETTE.lightTan),
    // The two front teeth, side by side in one piece.
    piece("head", ball(0, [0.06, 0.07, 0.03], [0, 0.77, 0.54]), PALETTE.white),
    ...eyes(EYES),
  ],
};

const GRANDMA_TAIL: Triple = [0, 0.16, -0.3];
const GRANDMA_EAR: Triple = [0.36, 1.33, 0.06];

export const GRANDMA_HEDGEHOG: CharacterDescription = {
  id: "grandma_hedgehog",
  bones: {
    ...critterBones({ ear: GRANDMA_EAR, eyes: EYES, tail: GRANDMA_TAIL }),
    spines: { pivot: [0, 0.97, 0], parent: "head" },
  },
  motions: CRITTER_MOTIONS,
  pieces: () => [
    ...roundBody(undefined, PALETTE.warmTaupe, PALETTE.peach),
    // The shawl, with its point at the front and a brooch.
    piece(
      "body",
      tube(0.41, 0.2, 0.32, 10).translate(0, 0.36, 0),
      PALETTE.orchidPurple,
    ),
    piece(
      "body",
      placed(cone(0.27, 0.3, 0.35), [0, 0.42, 0.27], { turn: [180, 0, 0] }),
      PALETTE.orchidPurple,
    ),
    piece(
      "body",
      ball(0, [0.06, 0.06, 0.04], [0, 0.48, 0.36]),
      PALETTE.plumPurple,
    ),
    roundHead(undefined, PALETTE.peach),
    ...spines(PALETTE.paleSlate),
    ...roundEars(GRANDMA_EAR, PALETTE.peach, PALETTE.blossomPink),
    ...muzzle(PALETTE.white),
    ...eyes(EYES),
  ],
};

const MOUSE_TAIL: Triple = [0.08, 0.16, -0.26];
const MOUSE_EAR: Triple = [0.46, 1.38, -0.02];

export const PIP_MOUSE: CharacterDescription = {
  id: "pip_mouse",
  bones: critterBones({ ear: MOUSE_EAR, eyes: EYES, tail: MOUSE_TAIL }),
  motions: CRITTER_MOTIONS,
  pieces: () => [
    ...roundBody(PALETTE.white, PALETTE.blossomPink, PALETTE.paleSlate),
    // The long tail, curled at its end.
    piece(
      "tail",
      placed(ring(0.21, 0.08, 9, 240), [0.24, 0.36, -0.25], {
        turn: [-30, 20, -35],
      }),
      PALETTE.blossomPink,
    ),
    roundHead(undefined, PALETTE.paleSlate),
    ...roundEars(MOUSE_EAR, PALETTE.paleSlate, PALETTE.blossomPink, 1.8),
    // The scarf, with one end hanging down.
    piece(
      "body",
      placed(ring(0.29, 0.16, 9), [0, 0.57, 0.02], {
        turn: [90, 0, 0],
        scale: [1, 1, 1.5],
      }),
      PALETTE.pondBlue,
    ),
    piece(
      "body",
      placed(capsule(0.08, 0.16), [0.14, 0.42, 0.34], {
        turn: [-8, 0, 8],
        scale: [1, 1, 0.5],
      }),
      PALETTE.pondBlue,
    ),
    ...muzzle(PALETTE.white, PALETTE.orchidPurple),
    ...eyes(EYES),
  ],
};
