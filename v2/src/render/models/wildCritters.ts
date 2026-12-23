/** The wild critters, with the proportions and the colours of their sprites. */
import { PALETTE, type PaletteColor } from "../palette";
import type {
  BoneDescription,
  CharacterDescription,
  CharacterMotions,
} from "./characterModel";
import { mirrored, motion, trotFoot } from "./critter";
import {
  ball,
  bothSides,
  capsule,
  cheeks,
  cone,
  dome,
  drop,
  ear,
  eyes,
  groundShadow,
  halfEye,
  type Piece,
  piece,
  placed,
  ring,
  smile,
  star,
  type Triple,
  tube,
} from "./kit";

/** Where the bones turn. Of a pair, it is the one on the viewer's right. */
interface WildJoints {
  /** The middle of the eye. */
  readonly eyes: Triple;
  readonly neck: Triple;
  /** The middle of the body, if the critter flies. */
  readonly body?: Triple;
  /** The middle of the sole, if it has feet that it lifts. */
  readonly foot?: Triple;
  /** Where the wing leaves the body, if it has wings. */
  readonly wing?: Triple;
}

/**
 * A wild critter. It has no rig: standing it breathes and blinks, and walking it
 * bobs and patters. One with wings flaps them, and one without feet or wings
 * stretches and shrinks as it creeps.
 */
function wildCritter(
  id: string,
  joints: WildJoints,
  pieces: () => Piece[],
): CharacterDescription {
  return {
    id,
    bones: wildBones(joints),
    motions: wildMotions(joints),
    pieces,
  };
}

function wildBones({
  eyes: [, eyeHeight, eyeDepth],
  neck,
  body = [0, 0.03, 0],
  foot,
  wing,
}: WildJoints): CharacterDescription["bones"] {
  const face: BoneDescription = {
    pivot: [0, eyeHeight, eyeDepth],
    parent: "head",
  };
  return {
    ground: { pivot: [0, 0, 0] },
    body: { pivot: body },
    head: { pivot: neck },
    eyes: face,
    eyes_happy: face,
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

function wildMotions({ foot, wing }: WildJoints): CharacterMotions {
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
function wings(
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
function feelers(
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
function spots(
  bone: string,
  color: PaletteColor,
  radii: Triple,
  points: readonly Triple[],
): Piece[] {
  return points.map((point) => piece(bone, ball(0, radii, point), color));
}

/** The points and the ones on the other side of the critter. */
function onBothSides(...points: readonly Triple[]): Triple[] {
  return points.flatMap((point) => [mirrored(point), point]);
}

/** The whites of the eyes of a dark face. The point is that of the right one. */
function eyeWhites(at: Triple, radii: Triple): Piece[] {
  return bothSides((_, x) => [
    piece(
      "head",
      placed(halfEye(radii), x < 0 ? mirrored(at) : at, {
        turn: [0, x * 20, 0],
      }),
      PALETTE.white,
    ),
  ]);
}

/** The feet of a critter with two. The point is the middle of the right one. */
function feet(at: Triple, radii: Triple, color: PaletteColor): Piece[] {
  return bothSides((side, x) => [
    piece(`foot_${side}`, ball(0, radii, x < 0 ? mirrored(at) : at), color),
  ]);
}

const FIREFLY_EYES: Triple = [0.1, 0.63, 0.335];
const FIREFLY_WING: Triple = [0.08, 0.72, -0.02];

export const FIREFLY = wildCritter(
  "firefly",
  {
    eyes: FIREFLY_EYES,
    neck: [0, 0.45, 0],
    body: [0, 0.45, -0.1],
    wing: FIREFLY_WING,
  },
  () => [
    groundShadow("ground", 0.36, 0.36),
    // The light at its back end.
    piece(
      "body",
      ball(1, [0.24, 0.23, 0.26], [0, 0.4, -0.2]),
      PALETTE.sunnyYellow,
    ),
    piece(
      "body",
      ball(1, [0.2, 0.2, 0.14], [0, 0.48, -0.07]),
      PALETTE.marigold,
    ),
    ...wings(FIREFLY_WING, 0.13, 0.42, PALETTE.paleSlate, {
      out: 68,
      back: 40,
    }),
    piece(
      "head",
      ball(2, [0.27, 0.26, 0.25], [0, 0.62, 0.08]),
      PALETTE.slateBlue,
    ),
    ...feelers([0.09, 0.84, 0.08], 0.17, 25, PALETTE.duskIndigo),
    ...eyeWhites([0.1, 0.63, 0.305], [0.085, 0.105, 0.03]),
    ...cheeks([0.18, 0.51, 0.24], 0.7),
    smile([0, 0.52, 0.31], 0.7),
    ...eyes(FIREFLY_EYES, 0.65),
  ],
);

const FROG_EYES: Triple = [0.19, 0.6, 0.18];

export const FROG = wildCritter(
  "frog",
  { eyes: FROG_EYES, neck: [0, 0.25, 0], foot: [0.34, 0, 0.05] },
  () => [
    groundShadow("ground", 0.58, 0.46),
    piece(
      "body",
      ball(1, [0.34, 0.26, 0.34], [0, 0.25, -0.05]),
      PALETTE.meadowGreen,
    ),
    piece("body", ball(1, [0.24, 0.17, 0.14], [0, 0.19, 0.2]), PALETTE.cream),
    // The big hind legs, folded at its sides.
    ...bothSides((side, x) => [
      piece(
        `foot_${side}`,
        dome(0.15, 0.3, 8)
          .scale(1, 1, 1.35)
          .translate(x * 0.31, 0, -0.08),
        PALETTE.meadowGreen,
      ),
    ]),
    ...feet([0.38, 0.03, 0.1], [0.13, 0.06, 0.13], PALETTE.leafGreen),
    piece(
      "head",
      ball(2, [0.35, 0.2, 0.28], [0, 0.4, 0.06]),
      PALETTE.meadowGreen,
    ),
    ...bothSides((_, x) => [
      piece(
        "head",
        dome(0.13, 0.23, 8).translate(x * 0.19, 0.48, 0.08),
        PALETTE.meadowGreen,
      ),
    ]),
    ...cheeks([0.27, 0.38, 0.23], 0.8),
    smile([0, 0.4, 0.33], 1.5),
    ...eyes(FROG_EYES, 0.75),
  ],
);

const SNAIL_EYES: Triple = [0.13, 0.7, 0.44];

export const SNAIL = wildCritter(
  "snail",
  { eyes: SNAIL_EYES, neck: [0, 0.2, 0.25] },
  () => [
    groundShadow("ground", 0.42, 0.6),
    piece(
      "body",
      ball(1, [0.26, 0.11, 0.52], [0, 0.07, 0.02]),
      PALETTE.warmTaupe,
    ),
    // The shell, with its winding on both sides.
    piece(
      "body",
      ball(2, [0.22, 0.33, 0.33], [0, 0.42, -0.14]),
      PALETTE.woodBrown,
    ),
    ...bothSides((_, x) =>
      (
        [
          [0.2, 0.17, 8],
          [0.09, 0.21, 5],
        ] as const
      ).map(([radius, out, sides]) =>
        piece(
          "body",
          placed(ring(radius, 0.07, sides), [x * out, 0.42, -0.14], {
            turn: [0, 90, 0],
          }),
          PALETTE.barkBrown,
        ),
      ),
    ),
    piece("head", ball(1, [0.17, 0.2, 0.17], [0, 0.25, 0.36]), PALETTE.peach),
    ...bothSides((_, x) => [
      piece(
        "head",
        placed(tube(0.045, 0.04, 0.32, 5), [x * 0.06, 0.36, 0.36], {
          turn: [0, 0, x * -12],
        }),
        PALETTE.peach,
      ),
      piece(
        "head",
        ball(0, [0.095, 0.1, 0.09], [x * 0.13, 0.7, 0.36]),
        PALETTE.peach,
      ),
    ]),
    ...cheeks([0.11, 0.24, 0.49], 0.6),
    smile([0, 0.26, 0.53], 0.8),
    ...eyes(SNAIL_EYES, 0.6),
  ],
);

const BIRD_EYES: Triple = [0.13, 0.57, 0.28];
const BIRD_WING: Triple = [0.27, 0.48, -0.04];

export const BIRD = wildCritter(
  "bird",
  { eyes: BIRD_EYES, neck: [0, 0.4, 0], foot: [0.1, 0, 0.06], wing: BIRD_WING },
  () => [
    groundShadow("ground", 0.44, 0.44),
    ...feet([0.1, 0.03, 0.1], [0.07, 0.05, 0.11], PALETTE.foxOrange),
    piece(
      "body",
      ball(1, [0.3, 0.28, 0.34], [0, 0.33, -0.04]),
      PALETTE.pondBlue,
    ),
    piece("body", ball(1, [0.2, 0.19, 0.14], [0, 0.29, 0.19]), PALETTE.cream),
    // Three tail feathers.
    ...[-1, 0, 1].map((x) =>
      piece(
        "body",
        placed(
          ball(0, [0.06, 0.17, 0.03], [0, 0.17, 0]),
          [x * 0.04, 0.36, -0.28],
          { turn: [-70, x * -22, 0] },
        ),
        PALETTE.deepWaterBlue,
      ),
    ),
    ...bothSides((side, x) => [
      piece(
        `wing_${side}`,
        placed(
          drop(0.14, 0.42, 0.4)
            .rotateX(Math.PI)
            .rotateY(Math.PI / 2),
          [x * 0.26, 0.52, 0.06],
          { turn: [50, 0, x * 24] },
        ),
        PALETTE.deepWaterBlue,
      ),
    ]),
    piece(
      "head",
      ball(2, [0.29, 0.26, 0.27], [0, 0.55, 0.04]),
      PALETTE.pondBlue,
    ),
    piece(
      "head",
      placed(cone(0.075, 0.18, 0.8), [0, 0.5, 0.27], { turn: [95, 0, 0] }),
      PALETTE.marigold,
    ),
    ...cheeks([0.2, 0.47, 0.22], 0.7),
    ...eyes(BIRD_EYES, 0.65),
  ],
);

const SQUIRREL_EYES: Triple = [0.16, 0.87, 0.29];

export const SQUIRREL = wildCritter(
  "squirrel",
  { eyes: SQUIRREL_EYES, neck: [0, 0.55, 0], foot: [0.14, 0, 0.1] },
  () => [
    groundShadow("ground", 0.5, 0.48),
    ...feet([0.15, 0.05, 0.12], [0.11, 0.08, 0.16], PALETTE.rustRed),
    piece("body", dome(0.26, 0.66, 8).scale(1, 1, 0.92), PALETTE.warmOchre),
    piece("body", ball(0, [0.19, 0.2, 0.1], [0, 0.3, 0.2]), PALETTE.cream),
    // The bushy tail, which curls over at the top.
    piece(
      "body",
      placed(
        drop(0.21, 0.95, 1).rotateX(Math.PI).translate(0, 0.95, 0),
        [0.12, 0.08, -0.22],
        { turn: [-12, 0, -16] },
      ),
      PALETTE.warmOchre,
    ),
    piece(
      "body",
      ball(0, [0.2, 0.2, 0.2], [0.36, 0.97, -0.3]),
      PALETTE.warmOchre,
    ),
    // An acorn between its paws.
    piece(
      "body",
      ball(0, [0.09, 0.1, 0.08], [0, 0.4, 0.32]),
      PALETTE.woodBrown,
    ),
    piece(
      "body",
      ball(0, [0.11, 0.05, 0.1], [0, 0.47, 0.32]),
      PALETTE.barkBrown,
    ),
    ...spots(
      "body",
      PALETTE.warmOchre,
      [0.07, 0.06, 0.09],
      onBothSides([0.12, 0.41, 0.28]),
    ),
    piece(
      "head",
      ball(2, [0.36, 0.3, 0.32], [0, 0.85, 0.02]),
      PALETTE.warmOchre,
    ),
    ...bothSides((_, x) =>
      ear("head", {
        at: [x * 0.22, 1.02, 0],
        color: PALETTE.warmOchre,
        inside: PALETTE.blossomPink,
        lean: x * -8,
        scale: [0.55, 0.62, 0.7],
        sides: 5,
      }),
    ),
    piece("head", ball(0, [0.2, 0.13, 0.14], [0, 0.75, 0.25]), PALETTE.cream),
    piece("head", ball(0, [0.05, 0.035, 0.04], [0, 0.82, 0.37]), PALETTE.cocoa),
    ...cheeks([0.27, 0.76, 0.2], 0.8),
    ...eyes(SQUIRREL_EYES, 0.85),
  ],
);

const BUTTERFLY_EYES: Triple = [0.075, 0.55, 0.36];
const BUTTERFLY_WING: Triple = [0.05, 0.52, 0.02];

export const BUTTERFLY = wildCritter(
  "butterfly",
  {
    eyes: BUTTERFLY_EYES,
    neck: [0, 0.48, 0.15],
    body: [0, 0.45, 0],
    wing: BUTTERFLY_WING,
  },
  () => [
    groundShadow("ground", 0.42, 0.36),
    piece(
      "body",
      placed(capsule(0.075, 0.36), [0, 0.44, -0.08], { turn: [80, 0, 0] }),
      PALETTE.plumPurple,
    ),
    // The upper wings and the smaller lower ones, all with a spot.
    ...wings(BUTTERFLY_WING, 0.23, 0.52, PALETTE.foxOrange, {
      out: 58,
      back: 42,
    }),
    ...wings(BUTTERFLY_WING, 0.15, 0.4, PALETTE.marigold, {
      out: 118,
      back: 42,
    }),
    ...bothSides((side, x) => [
      ...spots(
        `wing_${side}`,
        PALETTE.sunnyYellow,
        [0.09, 0.08, 0.08],
        [[x * 0.36, 0.67, -0.11]],
      ),
      ...spots(
        `wing_${side}`,
        PALETTE.sunnyYellow,
        [0.06, 0.05, 0.06],
        [[x * 0.28, 0.43, 0.11]],
      ),
    ]),
    piece(
      "head",
      ball(2, [0.18, 0.17, 0.17], [0, 0.53, 0.22]),
      PALETTE.orchidPurple,
    ),
    ...feelers([0.06, 0.67, 0.22], 0.2, 24, PALETTE.cocoa),
    ...cheeks([0.12, 0.48, 0.33], 0.45),
    smile([0, 0.48, 0.385], 0.5),
    ...eyes(BUTTERFLY_EYES, 0.55),
  ],
);

const LADYBUG_EYES: Triple = [0.09, 0.33, 0.55];

export const LADYBUG = wildCritter(
  "ladybug",
  { eyes: LADYBUG_EYES, neck: [0, 0.2, 0.3], foot: [0.28, 0, 0] },
  () => [
    groundShadow("ground", 0.5, 0.56),
    piece(
      "body",
      ball(1, [0.4, 0.42, 0.42], [0, 0.22, -0.08]),
      PALETTE.poppyRed,
    ),
    // The seam between the two halves of its shell.
    piece(
      "body",
      placed(ring(0.415, 0.05, 10, 180), [0, 0.22, -0.08], {
        turn: [90, 0, 90],
      }),
      PALETTE.berryCrimson,
    ),
    ...spots(
      "body",
      PALETTE.midnightBlue,
      [0.08, 0.08, 0.08],
      onBothSides([0.22, 0.55, 0.02], [0.24, 0.43, -0.31]),
    ),
    // Three legs on each side.
    ...bothSides((_, x) =>
      [0.16, -0.06, -0.28].map((z, leg) =>
        piece(
          // The middle one lifts with the two others on the other side.
          x < 0 === (leg !== 1) ? "foot_left" : "foot_right",
          ball(0, [0.05, 0.1, 0.05], [x * 0.33, 0.06, z]),
          PALETTE.midnightBlue,
        ),
      ),
    ),
    piece(
      "head",
      ball(1, [0.22, 0.2, 0.18], [0, 0.29, 0.37]),
      PALETTE.midnightBlue,
    ),
    ...feelers([0.09, 0.44, 0.38], 0.15, 28, PALETTE.midnightBlue),
    ...eyeWhites([0.09, 0.33, 0.515], [0.075, 0.09, 0.03]),
    ...cheeks([0.15, 0.23, 0.48], 0.55),
    smile([0, 0.24, 0.55], 0.6, PALETTE.paleSlate),
    ...eyes(LADYBUG_EYES, 0.55),
  ],
);

const DRAGONFLY_EYES: Triple = [0.1, 0.55, 0.47];
const DRAGONFLY_WING: Triple = [0.05, 0.55, 0.05];

export const DRAGONFLY = wildCritter(
  "dragonfly",
  {
    eyes: DRAGONFLY_EYES,
    neck: [0, 0.48, 0.2],
    body: [0, 0.48, 0],
    wing: DRAGONFLY_WING,
  },
  () => [
    groundShadow("ground", 0.36, 0.56),
    piece(
      "body",
      ball(1, [0.14, 0.13, 0.2], [0, 0.48, 0.06]),
      PALETTE.pondBlue,
    ),
    // The long tail with its light bands.
    piece(
      "body",
      placed(capsule(0.065, 0.5), [0, 0.45, -0.34], { turn: [86, 0, 0] }),
      PALETTE.deepWaterBlue,
    ),
    ...[-0.22, -0.36, -0.5].map((z) =>
      piece(
        "body",
        placed(tube(0.075, 0.075, 0.05), [0, 0.46, z], { turn: [86, 0, 0] }),
        PALETTE.skyCyan,
      ),
    ),
    ...wings(DRAGONFLY_WING, 0.09, 0.56, PALETTE.paleSlate, {
      out: 78,
      back: 70,
    }),
    ...wings(DRAGONFLY_WING, 0.08, 0.48, PALETTE.white, { out: 108, back: 70 }),
    piece(
      "head",
      ball(2, [0.2, 0.18, 0.18], [0, 0.53, 0.32]),
      PALETTE.pondBlue,
    ),
    ...cheeks([0.14, 0.46, 0.43], 0.5),
    smile([0, 0.47, 0.49], 0.6),
    ...eyes(DRAGONFLY_EYES, 0.65),
  ],
);

const CATERPILLAR_EYES: Triple = [0.11, 0.38, 0.55];

export const CATERPILLAR = wildCritter(
  "caterpillar",
  { eyes: CATERPILLAR_EYES, neck: [0, 0.2, 0.3], foot: [0.12, 0, 0] },
  () => [
    groundShadow("ground", 0.4, 0.72),
    // The segments behind the head, smaller and smaller, with a yellow spot on
    // top. Each has a tip that is hidden in the one before it.
    ...(
      [
        [0.21, 0.05],
        [0.19, -0.22],
        [0.16, -0.46],
      ] as const
    ).flatMap(([radius, z], nth) => [
      piece(
        "body",
        drop(radius, 2.4 * radius, 1)
          .rotateX(Math.PI / 2)
          .translate(0, radius + 0.05, z - 0.9 * radius),
        nth === 1 ? PALETTE.leafGreen : PALETTE.meadowGreen,
      ),
      piece(
        "body",
        ball(0, [0.06, 0.04, 0.06], [0, 2 * radius + 0.04, z]),
        PALETTE.sunnyYellow,
      ),
      ...bothSides((_, x) => {
        const at: Triple = [x * 0.1, 0, z];
        return [
          piece(
            // Side by side they lift in turn, and so do two behind each other.
            x < 0 === (nth !== 1) ? "foot_left" : "foot_right",
            tube(0.04, 0.05, 0.12, 4).translate(...at),
            PALETTE.pineGreen,
          ),
        ];
      }),
    ]),
    piece(
      "head",
      ball(2, [0.27, 0.26, 0.24], [0, 0.34, 0.33]),
      PALETTE.meadowGreen,
    ),
    ...feelers(
      [0.13, 0.54, 0.33],
      0.18,
      32,
      PALETTE.pineGreen,
      PALETTE.sunnyYellow,
    ),
    ...cheeks([0.19, 0.29, 0.5], 0.6),
    smile([0, 0.3, 0.57], 0.8),
    ...eyes(CATERPILLAR_EYES, 0.65),
  ],
);

const FAWN_EYES: Triple = [0.14, 0.98, 0.51];

export const FAWN = wildCritter(
  "fawn",
  { eyes: FAWN_EYES, neck: [0, 0.65, 0.2], foot: [0.14, 0, 0] },
  () => [
    groundShadow("ground", 0.44, 0.58),
    ...bothSides((_, x) =>
      [0.14, -0.26].flatMap((z) => {
        const at: Triple = [x * 0.13, 0, z];
        return [
          piece(
            trotFoot(at),
            tube(0.08, 0.07, 0.11, 5).translate(...at),
            PALETTE.cocoa,
          ),
          piece(
            trotFoot(at),
            tube(0.07, 0.07, 0.3, 5).translate(at[0], 0.11, z),
            PALETTE.woodBrown,
          ),
        ];
      }),
    ),
    piece(
      "body",
      ball(1, [0.25, 0.23, 0.38], [0, 0.5, -0.06]),
      PALETTE.woodBrown,
    ),
    piece(
      "body",
      placed(tube(0.15, 0.13, 0.3), [0, 0.55, 0.14], { turn: [25, 0, 0] }),
      PALETTE.woodBrown,
    ),
    // Its white spots and its short tail.
    ...spots(
      "body",
      PALETTE.cream,
      [0.045, 0.04, 0.045],
      [...onBothSides([0.13, 0.69, -0.1], [0.17, 0.6, -0.27])],
    ),
    piece("body", ball(0, [0.08, 0.1, 0.09], [0, 0.58, -0.43]), PALETTE.cream),
    piece(
      "head",
      ball(2, [0.28, 0.26, 0.27], [0, 0.94, 0.27]),
      PALETTE.woodBrown,
    ),
    ...bothSides((_, x) =>
      ear("head", {
        at: [x * 0.2, 1.03, 0.22],
        color: PALETTE.woodBrown,
        inside: PALETTE.blossomPink,
        lean: x * -68,
        scale: [0.6, 0.62, 0.7],
        sides: 5,
      }),
    ),
    piece("head", ball(0, [0.15, 0.11, 0.14], [0, 0.85, 0.48]), PALETTE.peach),
    piece("head", ball(0, [0.05, 0.04, 0.04], [0, 0.91, 0.6]), PALETTE.cocoa),
    ...eyes(FAWN_EYES, 0.8),
  ],
);

const RACCOON_EYES: Triple = [0.15, 0.83, 0.33];

/** The raccoon's tail from its foot to its tip, as widths of its bands. */
const RACCOON_TAIL = [0.09, 0.15, 0.18, 0.17, 0.12] as const;

export const RACCOON = wildCritter(
  "raccoon",
  { eyes: RACCOON_EYES, neck: [0, 0.55, 0], foot: [0.15, 0, 0.1] },
  () => [
    groundShadow("ground", 0.52, 0.5),
    ...feet([0.16, 0.05, 0.1], [0.12, 0.08, 0.16], PALETTE.duskIndigo),
    piece("body", ball(1, [0.28, 0.28, 0.25], [0, 0.32, 0]), PALETTE.coolGrey),
    piece("body", ball(0, [0.2, 0.2, 0.1], [0, 0.3, 0.2]), PALETTE.paleSlate),
    ...spots(
      "body",
      PALETTE.duskIndigo,
      [0.07, 0.07, 0.07],
      onBothSides([0.18, 0.36, 0.21]),
    ),
    // The striped tail.
    ...RACCOON_TAIL.map((width, nth) => {
      const next = RACCOON_TAIL[nth + 1] ?? 0;
      return piece(
        "body",
        placed(
          tube(width, next, 0.15, 5).translate(0, nth * 0.15, 0),
          [0.1, 0.2, -0.18],
          {
            turn: [-35, 0, -35],
          },
        ),
        nth % 2 === 0 ? PALETTE.coolGrey : PALETTE.duskIndigo,
      );
    }),
    piece(
      "head",
      ball(2, [0.37, 0.31, 0.32], [0, 0.82, 0.02]),
      PALETTE.coolGrey,
    ),
    ...bothSides((_, x) => [
      ...ear("head", {
        at: [x * 0.24, 0.98, 0],
        color: PALETTE.duskIndigo,
        inside: PALETTE.paleSlate,
        lean: x * -14,
        scale: [0.65, 0.55, 0.7],
        sides: 5,
      }),
      // The dark mask, with a white brow above it.
      piece(
        "head",
        ball(0, [0.16, 0.12, 0.1], [x * 0.17, 0.82, 0.25]),
        PALETTE.duskIndigo,
      ),
      piece(
        "head",
        placed(ball(0, [0.11, 0.04, 0.05], [0, 0, 0]), [x * 0.16, 0.97, 0.25], {
          turn: [0, 0, x * -10],
        }),
        PALETTE.white,
      ),
    ]),
    piece("head", ball(0, [0.19, 0.12, 0.16], [0, 0.71, 0.26]), PALETTE.white),
    piece("head", ball(0, [0.055, 0.04, 0.045], [0, 0.77, 0.41]), PALETTE.ink),
    ...eyes(RACCOON_EYES, 0.75),
  ],
);

const TURTLE_EYES: Triple = [0.09, 0.38, 0.62];

export const TURTLE = wildCritter(
  "turtle",
  { eyes: TURTLE_EYES, neck: [0, 0.25, 0.3], foot: [0.3, 0, 0] },
  () => [
    groundShadow("ground", 0.56, 0.62),
    ...bothSides((_, x) =>
      [0.22, -0.28].map((z) => {
        const at: Triple = [x * 0.32, 0, z];
        return piece(
          trotFoot(at),
          dome(0.14, 0.14, 8).translate(...at),
          PALETTE.leafGreen,
        );
      }),
    ),
    // The shell, with a rim and lighter plates.
    piece(
      "body",
      dome(0.42, 0.42, 10).translate(0, 0.17, -0.06),
      PALETTE.woodBrown,
    ),
    piece(
      "body",
      tube(0.47, 0.42, 0.08, 10).translate(0, 0.1, -0.06),
      PALETTE.barkBrown,
    ),
    piece(
      "body",
      ball(0, [0.14, 0.05, 0.14], [0, 0.57, -0.06]),
      PALETTE.lightTan,
    ),
    ...[45, 135, 225, 315].map((degrees) =>
      piece(
        "body",
        ball(0, [0.1, 0.1, 0.05], [0, 0, 0])
          .rotateX(-0.75)
          .translate(0, 0.45, 0.29)
          .rotateY((degrees * Math.PI) / 180)
          .translate(0, 0, -0.06),
        PALETTE.lightTan,
      ),
    ),
    piece(
      "body",
      ball(0, [0.06, 0.05, 0.12], [0, 0.13, -0.52]),
      PALETTE.leafGreen,
    ),
    piece(
      "head",
      ball(2, [0.21, 0.2, 0.2], [0, 0.35, 0.45]),
      PALETTE.meadowGreen,
    ),
    ...cheeks([0.15, 0.3, 0.59], 0.55),
    smile([0, 0.31, 0.645], 0.65),
    ...eyes(TURTLE_EYES, 0.6),
  ],
);

const SEAL_EYES: Triple = [0.14, 0.86, 0.42];

export const SEAL = wildCritter(
  "seal",
  { eyes: SEAL_EYES, neck: [0, 0.5, 0.1], foot: [0.36, 0, 0.2] },
  () => [
    groundShadow("ground", 0.56, 0.7),
    piece(
      "body",
      placed(ball(1, [0.33, 0.3, 0.54], [0, 0, 0]), [0, 0.3, -0.1], {
        turn: [-14, 0, 0],
      }),
      PALETTE.coolGrey,
    ),
    piece(
      "body",
      ball(1, [0.24, 0.29, 0.2], [0, 0.37, 0.27]),
      PALETTE.paleSlate,
    ),
    // The two flippers at its back end lie on the ground.
    ...[-1, 1].map((x) =>
      piece(
        "body",
        ball(0, [0.1, 0.05, 0.2], [0, 0, -0.16])
          .rotateY(x * 0.5)
          .translate(x * -0.04, 0.09, -0.5),
        PALETTE.slateBlue,
      ),
    ),
    ...bothSides((side, x) => [
      piece(
        `foot_${side}`,
        placed(
          drop(0.11, 0.44, 0.45).rotateX(Math.PI),
          [x * 0.24, 0.36, 0.16],
          { turn: [-28, 0, x * 42] },
        ),
        PALETTE.slateBlue,
      ),
    ]),
    piece(
      "head",
      ball(2, [0.31, 0.29, 0.29], [0, 0.82, 0.15]),
      PALETTE.coolGrey,
    ),
    piece(
      "head",
      ball(0, [0.17, 0.11, 0.12], [0, 0.74, 0.4]),
      PALETTE.paleSlate,
    ),
    piece("head", ball(0, [0.06, 0.045, 0.045], [0, 0.81, 0.5]), PALETTE.cocoa),
    ...cheeks([0.22, 0.75, 0.33], 0.7),
    ...eyes(SEAL_EYES, 0.8),
  ],
);

const BAT_EYES: Triple = [0.08, 0.66, 0.24];
const BAT_WING: Triple = [0.1, 0.52, -0.05];

export const BAT = wildCritter(
  "bat",
  {
    eyes: BAT_EYES,
    neck: [0, 0.5, 0],
    body: [0, 0.42, -0.02],
    wing: BAT_WING,
  },
  () => [
    groundShadow("ground", 0.42, 0.32),
    piece(
      "body",
      ball(1, [0.15, 0.19, 0.14], [0, 0.4, -0.02]),
      PALETTE.coolGrey,
    ),
    piece(
      "body",
      ball(0, [0.1, 0.13, 0.06], [0, 0.39, 0.09]),
      PALETTE.paleSlate,
    ),
    ...spots(
      "body",
      PALETTE.slateBlue,
      [0.04, 0.05, 0.05],
      onBothSides([0.06, 0.22, 0.02]),
    ),
    ...bothSides((side, x) => [
      // The skin of the wing, with its wavy edge, and the arm that holds it.
      piece(
        `wing_${side}`,
        placed(star(6, 0.27, 0.205, 0.05), [x * 0.32, 0.5, -0.07], {
          turn: [-20, 0, 0],
        }),
        PALETTE.plumPurple,
      ),
      piece(
        `wing_${side}`,
        placed(tube(0.035, 0.025, 0.42, 4), [x * 0.06, 0.56, -0.01], {
          turn: [-20, 0, x * -62],
        }),
        PALETTE.cocoa,
      ),
    ]),
    piece(
      "head",
      ball(2, [0.21, 0.19, 0.19], [0, 0.65, 0.04]),
      PALETTE.coolGrey,
    ),
    ...bothSides((_, x) =>
      ear("head", {
        at: [x * 0.12, 0.76, 0.02],
        color: PALETTE.slateBlue,
        inside: PALETTE.blossomPink,
        lean: x * -14,
        scale: [0.42, 0.42, 0.5],
        sides: 5,
      }),
    ),
    piece(
      "head",
      ball(1, [0.15, 0.12, 0.08], [0, 0.62, 0.17]),
      PALETTE.paleSlate,
    ),
    piece(
      "head",
      ball(0, [0.03, 0.025, 0.025], [0, 0.61, 0.26]),
      PALETTE.cocoa,
    ),
    ...cheeks([0.14, 0.59, 0.19], 0.5),
    ...eyes(BAT_EYES, 0.55),
  ],
);

const MOLE_EYES: Triple = [0.11, 0.42, 0.42];

export const MOLE = wildCritter(
  "mole",
  { eyes: MOLE_EYES, neck: [0, 0.2, 0.1], foot: [0.3, 0, 0.3] },
  () => [
    groundShadow("ground", 0.56, 0.58),
    piece(
      "body",
      ball(1, [0.41, 0.35, 0.43], [0, 0.3, -0.1]),
      PALETTE.barkBrown,
    ),
    piece(
      "body",
      ball(0, [0.05, 0.05, 0.13], [0, 0.2, -0.55]),
      PALETTE.blossomPink,
    ),
    piece(
      "head",
      ball(2, [0.27, 0.23, 0.24], [0, 0.34, 0.2]),
      PALETTE.woodBrown,
    ),
    piece("head", ball(0, [0.15, 0.11, 0.17], [0, 0.29, 0.4]), PALETTE.peach),
    piece(
      "head",
      ball(1, [0.085, 0.075, 0.07], [0, 0.32, 0.56]),
      PALETTE.blossomPink,
    ),
    // The big paws that it digs with, and their blunt claws.
    ...feet([0.33, 0.07, 0.28], [0.15, 0.09, 0.17], PALETTE.warmTaupe),
    ...bothSides((side, x) =>
      spots(
        `foot_${side}`,
        PALETTE.cream,
        [0.03, 0.03, 0.06],
        [0.24, 0.33, 0.42].map((out) => [x * out, 0.05, 0.43]),
      ),
    ),
    ...cheeks([0.2, 0.31, 0.36], 0.6),
    ...eyes(MOLE_EYES, 0.5),
  ],
);
