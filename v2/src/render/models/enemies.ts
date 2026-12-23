/**
 * The enemies, with the proportions and the colours of their sprites. They are
 * grumpy, never scary: furrowed brows and a pout, but no fangs, claws or red eyes.
 */
import { PALETTE } from "../palette";
import {
  ball,
  brows,
  cheeks,
  dome,
  eyes,
  groundShadow,
  grumpyMouth,
  bothSides,
  piece,
  placed,
  star,
  type Triple,
  tube,
} from "./kit";
import { feet, onBothSides, spots, unriggedCharacter, wings } from "./unrigged";

const SLIME_EYES: Triple = [0.2, 0.52, 0.45];

export const SULKY_SLIME = unriggedCharacter(
  "sulky_slime",
  { eyes: SLIME_EYES, grumpy: true },
  () => [
    groundShadow("ground", 0.74, 0.66),
    piece(
      "body",
      ball(2, [0.53, 0.7, 0.49], [0, 0.33, 0]),
      PALETTE.orchidPurple,
    ),
    // The darker rim that it spreads out in on the ground.
    piece("body", dome(0.6, 0.15, 12).scale(1, 1, 0.92), PALETTE.plumPurple),
    // Where it shines.
    piece(
      "body",
      placed(ball(0, [0.16, 0.05, 0.1], [0, 0, 0]), [-0.21, 0.9, 0.15], {
        turn: [35, 0, 28],
      }),
      PALETTE.blossomPink,
    ),
    piece(
      "body",
      ball(0, [0.05, 0.05, 0.04], [-0.37, 0.72, 0.18]),
      PALETTE.blossomPink,
    ),
    ...cheeks([0.34, 0.38, 0.37]),
    ...grumpyMouth([0, 0.36, 0.48], 1.5, PALETTE.plumPurple),
    ...brows([0.21, 0.7, 0.42], 1, PALETTE.plumPurple),
    ...eyes(SLIME_EYES, 0.95),
  ],
);

const THISTLE_EYES: Triple = [0.17, 0.58, 0.375];

export const THISTLE_BEAST = unriggedCharacter(
  "thistle_beast",
  { eyes: THISTLE_EYES, foot: [0.19, 0, 0.08], grumpy: true },
  () => [
    groundShadow("ground", 0.62, 0.56),
    ...feet([0.19, 0.06, 0.1], [0.14, 0.09, 0.18], PALETTE.pineGreen),
    piece("body", ball(2, [0.45, 0.41, 0.42], [0, 0.49, 0]), PALETTE.leafGreen),
    // A leaf for each arm.
    ...bothSides((_, x) => [
      piece(
        "body",
        placed(
          ball(0, [0.1, 0.18, 0.05], [0, 0.16, 0]),
          [x * 0.4, 0.46, 0.02],
          { turn: [0, 0, x * -68] },
        ),
        PALETTE.meadowGreen,
      ),
    ]),
    // The flower: tufts with round ends around a darker middle.
    piece(
      "body",
      ball(0, [0.16, 0.16, 0.16], [0, 0.9, -0.06]),
      PALETTE.plumPurple,
    ),
    ...[0, 60, 120, 180, 240, 300].map((degrees) =>
      piece(
        "body",
        ball(0, [0.1, 0.2, 0.1], [0, 0.17, 0])
          .rotateX(0.7)
          .rotateY((degrees * Math.PI) / 180)
          .translate(0, 0.87, -0.06),
        PALETTE.orchidPurple,
      ),
    ),
    piece(
      "body",
      ball(0, [0.09, 0.17, 0.09], [0, 1.08, -0.06]),
      PALETTE.blossomPink,
    ),
    ...spots(
      "body",
      PALETTE.meadowGreen,
      [0.05, 0.05, 0.05],
      onBothSides([0.29, 0.72, -0.18]),
    ),
    ...cheeks([0.3, 0.47, 0.29]),
    ...grumpyMouth([0, 0.44, 0.4], 1.3, PALETTE.deepTeal),
    ...brows([0.18, 0.71, 0.29], 0.95, PALETTE.deepTeal),
    ...eyes(THISTLE_EYES, 0.9),
  ],
);

const MUSHROOM_EYES: Triple = [0.15, 0.51, 0.35];

/** Tips the cap to the back, so that the high camera sees the face below it. */
const CAP_TILT = -24;

export const GRUMPY_MUSHROOM = unriggedCharacter(
  "grumpy_mushroom",
  { eyes: MUSHROOM_EYES, foot: [0.17, 0, 0.08], grumpy: true },
  () => {
    const cap = { turn: [CAP_TILT, 0, 0] } as const;
    const capFoot: Triple = [0, 0.82, -0.12];
    return [
      groundShadow("ground", 0.66, 0.6),
      ...feet([0.17, 0.05, 0.1], [0.12, 0.08, 0.16], PALETTE.warmTaupe),
      piece("body", ball(2, [0.4, 0.42, 0.37], [0, 0.46, 0]), PALETTE.cream),
      piece(
        "body",
        placed(dome(0.58, 0.5, 12), capFoot, cap),
        PALETTE.poppyRed,
      ),
      // The gills under the cap, and its darker rim.
      piece(
        "body",
        placed(tube(0.3, 0.57, 0.08, 12).translate(0, -0.08, 0), capFoot, cap),
        PALETTE.peach,
      ),
      piece(
        "body",
        placed(tube(0.59, 0.58, 0.07, 12), capFoot, cap),
        PALETTE.berryCrimson,
      ),
      ...(
        [
          [0, 0.42, 0.24, 0.1],
          [0.34, 0.27, 0.3, 0.08],
          [-0.37, 0.27, 0.25, 0.08],
          [0.36, 0.3, -0.2, 0.09],
          [-0.27, 0.39, -0.14, 0.08],
          [-0.06, 0.29, -0.42, 0.09],
        ] as const
      ).map(([x, y, z, radius]) =>
        piece(
          "body",
          placed(
            ball(0, [radius, 0.6 * radius, radius], [x, y, z]),
            capFoot,
            cap,
          ),
          PALETTE.cream,
        ),
      ),
      ...cheeks([0.29, 0.4, 0.27]),
      ...grumpyMouth([0, 0.38, 0.365], 1.2, PALETTE.cocoa),
      ...brows([0.16, 0.66, 0.31], 0.9, PALETTE.barkBrown),
      ...eyes(MUSHROOM_EYES, 0.85),
    ];
  },
);

const PINECONE_EYES: Triple = [0.19, 0.58, 0.44];

export const ROLLING_PINECONE = unriggedCharacter(
  "rolling_pinecone",
  { eyes: PINECONE_EYES, grumpy: true },
  () => [
    groundShadow("ground", 0.7, 0.66),
    piece("body", ball(2, [0.5, 0.58, 0.47], [0, 0.54, 0]), PALETTE.woodBrown),
    piece("body", ball(1, [0.5, 0.3, 0.48], [0, 0.24, 0]), PALETTE.barkBrown),
    // Rows of scales with a wavy rim, which stay clear of the face.
    ...(
      [
        [0.34, 0.53, 14, -0.1],
        [0.57, 0.53, 14, -0.1],
        [0.79, 0.47, 12, -0.08],
        [0.95, 0.4, 10, 0],
        [1.07, 0.24, 7, 0],
      ] as const
    ).map(([y, radius, points, z]) =>
      piece(
        "body",
        placed(star(points, radius, 0.88 * radius, 0.1), [0, y, z], {
          turn: [-84, 0, 0],
        }),
        PALETTE.lightTan,
      ),
    ),
    ...grumpyMouth([0, 0.4, 0.47], 1.4, PALETTE.cocoa),
    ...brows([0.2, 0.74, 0.4], 1, PALETTE.cocoa),
    ...eyes(PINECONE_EYES, 0.95),
  ],
);

const BEE_EYES: Triple = [0.15, 0.6, 0.31];
const BEE_WING: Triple = [0.14, 0.76, -0.08];

export const BUZZY_BEE = unriggedCharacter(
  "buzzy_bee",
  { eyes: BEE_EYES, body: [0, 0.5, 0], wing: BEE_WING, grumpy: true },
  () => [
    groundShadow("ground", 0.46, 0.44),
    piece(
      "body",
      ball(2, [0.41, 0.34, 0.44], [0, 0.5, -0.06]),
      PALETTE.marigold,
    ),
    // Two stripes around its back half, so that they stay clear of the face.
    ...(
      [
        [-0.17, 0.41, 0.375],
        [-0.35, 0.32, 0.215],
      ] as const
    ).map(([z, front, back]) =>
      piece(
        "body",
        placed(tube(front, back, 0.1, 12), [0, 0.5, z], {
          turn: [-90, 0, 0],
          scale: [1, 1, 0.83],
        }),
        PALETTE.cocoa,
      ),
    ),
    ...wings(BEE_WING, 0.17, 0.5, PALETTE.paleSlate, { out: 56, back: 35 }),
    ...cheeks([0.28, 0.5, 0.24], 0.9),
    ...grumpyMouth([0, 0.48, 0.36], 1.1, PALETTE.cocoa),
    ...brows([0.16, 0.7, 0.225], 0.8, PALETTE.cocoa),
    ...eyes(BEE_EYES, 0.8),
  ],
);
