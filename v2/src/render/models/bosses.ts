/**
 * The bosses, with the proportions and the colours of their sprites: about twice
 * as big as an enemy, and just as grumpy without being scary.
 */
import { PALETTE } from "../palette";
import {
  ball,
  bothSides,
  brows,
  cheeks,
  eyes,
  groundShadow,
  grumpyMouth,
  piece,
  placed,
  ring,
  star,
  type Triple,
  tube,
} from "./kit";
import { onBothSides, spots, unriggedCharacter, wings } from "./unrigged";

const GRUB_EYES: Triple = [0.29, 1.24, 1.15];

export const GRUMBLING_GRUB = unriggedCharacter(
  "grumbling_grub",
  {
    eyes: GRUB_EYES,
    neck: [0, 0.8, 0.4],
    foot: [0.8, 0, 0.2],
    grumpy: true,
  },
  () => [
    groundShadow("ground", 1.5, 2.1),
    // Three stubby feet on each side.
    ...bothSides((_, x) =>
      [0.55, 0.15, -0.25].map((z, nth) =>
        piece(
          // Side by side they lift in turn, and so do two behind each other.
          x < 0 === (nth !== 1) ? "foot_left" : "foot_right",
          ball(1, [0.24, 0.16, 0.2], [x * (0.72 + 0.12 * nth), 0.1, z]),
          PALETTE.marigold,
        ),
      ),
    ),
    // Its plump segments, smaller and smaller to the back.
    ...(
      [
        [[1.02, 0.66, 0.66], 0.1, PALETTE.sunnyYellow],
        [[0.94, 0.72, 0.52], -0.52, PALETTE.marigold],
        [[0.78, 0.62, 0.48], -1.02, PALETTE.sunnyYellow],
        [[0.56, 0.46, 0.42], -1.44, PALETTE.marigold],
      ] as const
    ).map(([radii, z, color]) =>
      piece("body", ball(2, radii, [0, radii[1] + 0.04, z]), color),
    ),
    piece(
      "head",
      ball(3, [0.78, 0.7, 0.66], [0, 1.02, 0.6]),
      PALETTE.sunnyYellow,
    ),
    // Two thick feelers with a knob.
    ...bothSides((_, x) => {
      const at: Triple = [x * 0.3, 1.56, 0.5];
      const turn: Triple = [-8, 0, x * -26];
      return [
        piece(
          "head",
          placed(tube(0.08, 0.06, 0.62, 6), at, { turn }),
          PALETTE.marigold,
        ),
        piece(
          "head",
          placed(ball(1, [0.16, 0.16, 0.16], [0, 0.66, 0]), at, { turn }),
          PALETTE.sunnyYellow,
        ),
      ];
    }),
    // Where it shines.
    piece(
      "head",
      placed(ball(1, [0.17, 0.04, 0.1], [0, 0, 0]), [-0.36, 1.58, 0.78], {
        turn: [30, 0, 22],
      }),
      PALETTE.white,
    ),
    ...cheeks([0.55, 1.02, 0.98], 1.9),
    ...grumpyMouth([0, 0.97, 1.235], 2.3, PALETTE.barkBrown),
    ...brows([0.32, 1.49, 1.0], 1.3, PALETTE.barkBrown),
    ...eyes(GRUB_EYES, 1.25),
  ],
);

const BRISTLECONE_EYES: Triple = [0.28, 1.26, 0.61];

export const BRISTLECONE = unriggedCharacter(
  "bristlecone",
  { eyes: BRISTLECONE_EYES, foot: [0.5, 0, 0.16], grumpy: true },
  () => [
    groundShadow("ground", 1.2, 1.05),
    // The ends of its roots, which it walks on.
    ...bothSides((side, x) => [
      piece(
        `foot_${side}`,
        ball(1, [0.27, 0.18, 0.36], [x * 0.48, 0.12, 0.22]),
        PALETTE.barkBrown,
      ),
    ]),
    // The stout trunk, with darker bark around its foot.
    piece("body", ball(3, [0.74, 1.02, 0.66], [0, 1.08, 0]), PALETTE.woodBrown),
    piece("body", ball(2, [0.74, 0.48, 0.67], [0, 0.55, 0]), PALETTE.barkBrown),
    // Two crooked branches for arms, each with a tuft of needles.
    ...bothSides((_, x) => [
      piece(
        "body",
        placed(tube(0.14, 0.11, 0.42), [x * 0.6, 0.98, 0], {
          turn: [0, 0, x * -58],
        }),
        PALETTE.barkBrown,
      ),
      piece(
        "body",
        ball(1, [0.12, 0.12, 0.12], [x * 0.96, 1.2, 0]),
        PALETTE.barkBrown,
      ),
      piece(
        "body",
        placed(tube(0.11, 0.08, 0.42), [x * 0.96, 1.2, 0], {
          turn: [0, 0, x * -14],
        }),
        PALETTE.barkBrown,
      ),
      piece(
        "body",
        ball(2, [0.25, 0.2, 0.24], [x * 1.07, 1.68, 0]),
        PALETTE.leafGreen,
      ),
      piece(
        "body",
        placed(star(9, 0.31, 0.25, 0.16), [x * 1.07, 1.62, 0], {
          turn: [-90, 0, 0],
        }),
        PALETTE.pineGreen,
      ),
    ]),
    // The needles on its top.
    piece(
      "body",
      placed(star(13, 0.62, 0.52, 0.3), [0, 1.94, -0.04], {
        turn: [-96, 0, 0],
      }),
      PALETTE.pineGreen,
    ),
    piece(
      "body",
      ball(2, [0.5, 0.3, 0.46], [0, 2.04, -0.05]),
      PALETTE.leafGreen,
    ),
    piece(
      "body",
      placed(ball(1, [0.14, 0.04, 0.09], [0, 0, 0]), [-0.19, 2.29, 0.1], {
        turn: [25, 0, 18],
      }),
      PALETTE.meadowGreen,
    ),
    // Knots in the bark.
    ...spots(
      "body",
      PALETTE.lightTan,
      [0.12, 0.08, 0.06],
      [
        [-0.42, 1.68, 0.3],
        [0.34, 1.5, -0.5],
        [-0.3, 1.1, -0.61],
      ],
    ),
    ...cheeks([0.45, 1.07, 0.51], 1.6),
    ...grumpyMouth([0, 1.02, 0.655], 1.9, PALETTE.cocoa),
    ...brows([0.32, 1.5, 0.52], 1.3, PALETTE.cocoa),
    ...eyes(BRISTLECONE_EYES, 1.15),
  ],
);

const CRAB_EYES: Triple = [0.24, 1.0, 0.65];

export const CRANKY_CRAB = unriggedCharacter(
  "cranky_crab",
  { eyes: CRAB_EYES, foot: [0.6, 0, 0.1], grumpy: true },
  () => [
    groundShadow("ground", 1.3, 0.95),
    // Three stubby legs on each side.
    ...bothSides((_, x) =>
      [0.28, -0.04, -0.36].map((z, nth) =>
        piece(
          // The middle one lifts with the two others on the other side.
          x < 0 === (nth !== 1) ? "foot_left" : "foot_right",
          placed(ball(1, [0.13, 0.26, 0.12], [0, 0, 0]), [x * 0.6, 0.2, z], {
            turn: [0, 0, x * 24],
          }),
          PALETTE.rustRed,
        ),
      ),
    ),
    piece("body", ball(3, [0.8, 0.58, 0.62], [0, 0.8, 0]), PALETTE.foxOrange),
    // The lighter middle, with the face on it.
    piece(
      "body",
      ball(2, [0.56, 0.46, 0.34], [0, 0.88, 0.33]),
      PALETTE.marigold,
    ),
    // Bumps on its shell.
    ...spots(
      "body",
      PALETTE.rustRed,
      [0.1, 0.07, 0.1],
      [
        [0, 1.38, -0.08],
        ...onBothSides([0.34, 1.29, -0.12], [0.54, 1.12, -0.24]),
        ...onBothSides([0.2, 1.18, -0.42]),
      ],
    ),
    // Its round claws, which are open to the front but have no points.
    ...bothSides((_, x) => [
      piece(
        "body",
        placed(tube(0.12, 0.1, 0.4), [x * 0.66, 0.72, 0.2], {
          turn: [60, 0, x * -50],
        }),
        PALETTE.rustRed,
      ),
      piece(
        "body",
        ball(2, [0.27, 0.22, 0.24], [x * 1.0, 0.76, 0.42]),
        PALETTE.warmOchre,
      ),
      ...[-1, 1].map((end) =>
        piece(
          "body",
          ball(1, [0.12, 0.13, 0.2], [x * 1.0 + end * 0.14, 0.8, 0.66]),
          PALETTE.warmOchre,
        ),
      ),
    ]),
    ...cheeks([0.41, 0.86, 0.585], 1.6),
    ...grumpyMouth([0, 0.8, 0.68], 1.8, PALETTE.cocoa),
    ...brows([0.27, 1.17, 0.545], 1.1, PALETTE.cocoa),
    ...eyes(CRAB_EYES, 1.1),
  ],
);

const QUEEN_EYES: Triple = [0.26, 1.13, 0.585];
const QUEEN_WING: Triple = [0.34, 1.35, -0.1];

export const QUEEN_GRUMBLEBEE = unriggedCharacter(
  "queen_grumblebee",
  { eyes: QUEEN_EYES, body: [0, 0.94, 0], wing: QUEEN_WING, grumpy: true },
  () => [
    groundShadow("ground", 1.15, 1.05),
    // The knot of roots that she guards.
    ...(
      [
        [0.62, -0.16, 0.08],
        [0.5, 0.3, -0.12],
        [0.42, -0.34, -0.22],
      ] as const
    ).map(([radius, x, z]) =>
      piece(
        "ground",
        placed(ring(radius, 0.2, 12), [x, 0.05, z], { turn: [90, 0, 0] }),
        PALETTE.barkBrown,
      ),
    ),
    piece(
      "body",
      ball(3, [0.76, 0.63, 0.72], [0, 0.94, -0.06]),
      PALETTE.marigold,
    ),
    // Two stripes around her back half, so that they stay clear of the face.
    ...(
      [
        [-0.2, 0.765, 0.7],
        [-0.5, 0.62, 0.45],
      ] as const
    ).map(([z, front, back]) =>
      piece(
        "body",
        placed(tube(front, back, 0.17, 18), [0, 0.94, z], {
          turn: [-90, 0, 0],
          scale: [1, 1, 0.83],
        }),
        PALETTE.cocoa,
      ),
    ),
    // Her papery nest, three balls that she carries on her back.
    piece("body", ball(2, [0.34, 0.32, 0.3], [0, 1.72, -0.34]), PALETTE.cream),
    ...onBothSides([0.4, 1.56, -0.36]).map((at) =>
      piece("body", ball(2, [0.27, 0.26, 0.25], at), PALETTE.cream),
    ),
    ...wings(QUEEN_WING, 0.32, 0.95, PALETTE.paleSlate, { out: 66, back: 28 }),
    ...cheeks([0.46, 0.97, 0.46], 1.6),
    ...grumpyMouth([0, 0.9, 0.655], 1.9, PALETTE.cocoa),
    ...brows([0.29, 1.35, 0.43], 1.2, PALETTE.cocoa),
    ...eyes(QUEEN_EYES, 1.15),
  ],
);
