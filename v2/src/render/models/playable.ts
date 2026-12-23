/** The critters a player can be, with the proportions of their sprites. */
import { PALETTE, type PaletteColor } from "../palette";
import type { CharacterDescription } from "./characterModel";
import {
  critterBones,
  mirrored,
  muzzle,
  pointedEars,
  roundBody,
  roundHead,
} from "./critter";
import {
  ball,
  bothSides,
  capsule,
  cheeks,
  cone,
  drop,
  eyes,
  foot,
  groundShadow,
  type Piece,
  piece,
  type PieceColor,
  placed,
  smile,
  star,
  tail,
  type Triple,
  tube,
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

const HEDGEHOG_TAIL: Triple = [0, 0.16, -0.3];
const HEDGEHOG_EAR: Triple = [0.36, 1.33, 0.06];

export const HEDGEHOG: CharacterDescription = {
  id: "hedgehog",
  bones: {
    ...critterBones({ ear: HEDGEHOG_EAR, eyes: EYES, tail: HEDGEHOG_TAIL }),
    spines: { pivot: [0, 0.97, 0], parent: "head" },
  },
  pieces: () => [
    ...roundBody(PALETTE.cream, PALETTE.peach),
    piece("tail", ball(0, [0.1, 0.08, 0.14], HEDGEHOG_TAIL), "fur"),
    roundHead(),
    // Rings of spines, one behind the other from the face down the back.
    ...(
      [
        [15, 0.72, 1.02, -0.04, -8],
        [13, 0.64, 0.95, -0.18, -20],
        [11, 0.54, 0.84, -0.31, -34],
        [8, 0.42, 0.68, -0.4, -52],
      ] as const
    ).map(([points, radius, y, z, back]) =>
      piece(
        "spines",
        placed(star(points, radius, radius * 0.78, 0.5), [0, y, z], {
          turn: [back, 0, 0],
        }),
        PALETTE.barkBrown,
      ),
    ),
    ...bothSides((side, x) => {
      const [, y, z] = HEDGEHOG_EAR;
      const [outer, inner]: Triple[] = [
        [x * 0.36, y, z],
        [x * 0.36, y, z + 0.06],
      ];
      return [
        piece(`ear_${side}`, ball(1, [0.14, 0.14, 0.08], outer), "fur"),
        piece(
          `ear_${side}`,
          ball(0, [0.08, 0.08, 0.05], inner),
          PALETTE.blossomPink,
        ),
      ];
    }),
    ...muzzle(PALETTE.cream),
    ...eyes(EYES),
  ],
};

interface HorseLooks {
  readonly ear: Triple;
  readonly eyes: Triple;
  readonly body: Triple;
  readonly head: Triple;
  /** How high the middles of the body and the head are. */
  readonly heights: readonly [body: number, head: number];
  readonly mane: PaletteColor;
  readonly muzzle: PaletteColor;
}

/** A horse on four legs, of which two diagonal ones lift at once, as in a trot. */
function horse(
  id: string,
  looks: HorseLooks,
  markings: () => Piece[],
): CharacterDescription {
  const { ear: earFoot, eyes: eye, body, head, mane } = looks;
  const [bodyY, headY] = looks.heights;
  const tailFoot: Triple = [0, bodyY + 0.12, -body[2] - 0.02];
  return {
    id,
    bones: {
      ...critterBones({ ear: earFoot, eyes: eye, tail: tailFoot }),
      mane: { pivot: [0, 0.6, 0], parent: "head" },
    },
    pieces: () => [
      groundShadow("ground", 0.6, 0.65),
      piece("body", ball(2, body, [0, bodyY, -0.05]), "fur"),
      ...bothSides((side, x) =>
        [0.16, -0.26].flatMap((z) => {
          const lifted = z > 0 ? side : x < 0 ? "right" : "left";
          const at: Triple = [x * 0.16, 0, z];
          return [
            piece(
              `foot_${lifted}`,
              tube(0.115, 0.105, 0.1).translate(...at),
              PALETTE.cocoa,
            ),
            piece(
              `foot_${lifted}`,
              tube(0.105, 0.09, bodyY - 0.1).translate(at[0], 0.1, z),
              "fur",
            ),
          ];
        }),
      ),
      piece(
        "tail",
        placed(drop(0.15, bodyY + 0.1, 1), tailFoot, { turn: [-150, 0, 0] }),
        mane,
      ),
      piece("head", ball(3, head, [0, headY, 0.05]), "fur"),
      ...pointedEars(earFoot, PALETTE.blossomPink, 14, [0.7, 0.62, 0.9]),
      piece(
        "head",
        ball(1, [0.28, 0.19, 0.28], [0, headY - 0.17, 0.4]),
        looks.muzzle,
      ),
      ...[-0.09, 0.09].map((x) =>
        piece(
          "head",
          ball(0, [0.03, 0.04, 0.03], [x, headY - 0.1, 0.64]),
          PALETTE.cocoa,
        ),
      ),
      piece("mane", ball(1, [0.2, 0.15, 0.22], [0, headY + 0.38, 0.17]), mane),
      piece(
        "mane",
        ball(1, [0.15, 0.46, 0.34], [0, headY + 0.05, -0.21]),
        mane,
      ),
      ...markings(),
      ...eyes(eye),
    ],
  };
}

export const HORSE = horse(
  "horse",
  {
    ear: [0.26, 1.4, 0],
    eyes: [0.22, 1.12, 0.41],
    body: [0.31, 0.3, 0.42],
    head: [0.46, 0.45, 0.45],
    heights: [0.42, 1.06],
    mane: PALETTE.cream,
    muzzle: PALETTE.lightTan,
  },
  () => [
    // A white blaze from the forelock to the muzzle.
    piece(
      "head",
      placed(capsule(0.05, 0.2), [0, 1.17, 0.45], { turn: [-14, 0, 0] }),
      PALETTE.white,
    ),
  ],
);

export const PONY = horse(
  "pony",
  {
    ear: [0.24, 1.24, 0],
    eyes: [0.23, 1, 0.42],
    body: [0.37, 0.29, 0.42],
    head: [0.5, 0.42, 0.45],
    heights: [0.36, 0.95],
    mane: PALETTE.orchidPurple,
    muzzle: PALETTE.peach,
  },
  () => [],
);

const DOLL_EYES: Triple = [0.17, 1.03, 0.37];
const DOLL_EAR: Triple = [0.42, 0.98, 0];

interface DollLooks {
  readonly skin: PaletteColor;
  /** Where her bow, her tutu or her backpack hangs. */
  readonly back: Triple;
  readonly shoes: PieceColor;
}

/** A doll. Her coat is her outfit, so only her clothes may take its colours. */
function doll(
  id: string,
  { skin, back, shoes }: DollLooks,
  clothesAndHair: () => Piece[],
): CharacterDescription {
  const neck = { pivot: [0, 0.7, 0], parent: "head" } as const;
  return {
    id,
    bones: {
      ...critterBones({
        ear: DOLL_EAR,
        eyes: DOLL_EYES,
        tail: back,
        foot: [0.13, 0, 0.04],
      }),
      hair: neck,
      hair_back: neck,
    },
    pieces: () => [
      groundShadow("ground", 0.55, 0.45),
      ...bothSides((side, x) => [
        piece(
          `foot_${side}`,
          tube(0.065, 0.065, 0.3).translate(x * 0.13, 0.08, 0),
          skin,
        ),
        foot(`foot_${side}`, [x * 0.13, 0.06, 0.05], shoes),
        piece(
          `ear_${side}`,
          ball(0, [0.08, 0.11, 0.08], x < 0 ? mirrored(DOLL_EAR) : DOLL_EAR),
          skin,
        ),
      ]),
      piece("head", ball(2, [0.41, 0.38, 0.39], [0, 1.03, 0]), skin),
      ...cheeks([0.25, 0.91, 0.29]),
      smile([0, 0.9, 0.36]),
      ...eyes(DOLL_EYES),
      ...clothesAndHair(),
    ],
  };
}

/** Two arms in one colour, from the shoulders down or out to the sides. */
function arms(color: PaletteColor, out: number): Piece[] {
  return bothSides((_, x) => {
    const angle = (out * Math.PI) / 180;
    const at: Triple = [
      x * (0.15 + 0.17 * Math.sin(angle)),
      0.62 - 0.17 * Math.cos(angle),
      0.03,
    ];
    return [
      piece(
        "body",
        placed(capsule(0.06, 0.26), at, { turn: [0, 0, x * out] }),
        color,
      ),
    ];
  });
}

/** The hair on the head, which leaves the face free. */
function hairCap(color: PaletteColor): Piece[] {
  return [
    piece("hair_back", ball(2, [0.45, 0.42, 0.38], [0, 1.06, -0.1]), color),
    piece("hair", ball(2, [0.43, 0.26, 0.42], [0, 1.24, 0]), color),
  ];
}

export const DOLL_STAR = doll(
  "doll_star",
  { skin: PALETTE.peach, back: [0, 0.52, -0.24], shoes: "fur" },
  () => [
    piece("body", tube(0.36, 0.13, 0.5, 9).translate(0, 0.2, 0), "fur"),
    piece(
      "body",
      tube(0.375, 0.345, 0.07, 9).translate(0, 0.18, 0),
      "furDetail",
    ),
    piece(
      "body",
      tube(0.19, 0.1, 0.08).translate(0, 0.62, 0.01),
      PALETTE.white,
    ),
    ...arms(PALETTE.peach, 38),
    // The bow at the back of her dress.
    ...[-1, 1].map((x) =>
      piece(
        "tail",
        placed(cone(0.12, 0.22, 0.5), [x * 0.2, 0.52, -0.25], {
          turn: [0, 0, x * 90],
        }),
        PALETTE.white,
      ),
    ),
    ...hairCap(PALETTE.barkBrown),
    ...[-0.45, 0.45].map((x) =>
      piece(
        "hair_back",
        ball(1, [0.2, 0.2, 0.2], [x, 1.42, -0.06]),
        PALETTE.barkBrown,
      ),
    ),
    piece(
      "hair",
      placed(star(5, 0.15, 0.07, 0.1), [0.22, 1.4, 0.33], {
        turn: [-35, 25, 0],
      }),
      PALETTE.sunnyYellow,
    ),
  ],
);

export const DOLL_DANCER = doll(
  "doll_dancer",
  { skin: PALETTE.woodBrown, back: [0, 0.46, 0], shoes: "fur" },
  () => [
    piece("body", tube(0.15, 0.15, 0.3).translate(0, 0.42, 0), "fur"),
    // Two wavy layers of her tutu; the lower one swings.
    ...(
      [
        ["body", 0.52, 0.47, "fur"],
        ["tail", 0.56, 0.41, "furDetail"],
      ] as const
    ).map(([bone, radius, y, color]) =>
      piece(
        bone,
        placed(star(9, radius, radius * 0.86, 0.16), [0, y, 0], {
          turn: [-90, 0, 0],
        }),
        color,
      ),
    ),
    ...bothSides((side, x) => [
      piece(
        `foot_${side}`,
        tube(0.075, 0.075, 0.05).translate(x * 0.13, 0.17, 0),
        PALETTE.white,
      ),
    ]),
    ...arms(PALETTE.woodBrown, 75),
    ...hairCap(PALETTE.duskIndigo),
    piece(
      "hair_back",
      ball(1, [0.21, 0.19, 0.21], [0, 1.61, -0.08]),
      PALETTE.duskIndigo,
    ),
    piece(
      "hair_back",
      tube(0.19, 0.19, 0.07).translate(0, 1.45, -0.08),
      PALETTE.white,
    ),
  ],
);

export const DOLL_EXPLORER = doll(
  "doll_explorer",
  { skin: PALETTE.peach, back: [0, 0.68, -0.18], shoes: PALETTE.barkBrown },
  () => [
    piece("body", tube(0.25, 0.16, 0.42).translate(0, 0.3, 0), "fur"),
    piece("body", tube(0.27, 0.25, 0.14).translate(0, 0.2, 0), "furDetail"),
    piece(
      "body",
      tube(0.25, 0.245, 0.06).translate(0, 0.34, 0),
      PALETTE.barkBrown,
    ),
    piece(
      "body",
      ball(0, [0.06, 0.06, 0.04], [0, 0.37, 0.24]),
      PALETTE.marigold,
    ),
    ...bothSides((side, x) => [
      piece(
        `foot_${side}`,
        tube(0.08, 0.08, 0.06).translate(x * 0.13, 0.15, 0),
        PALETTE.white,
      ),
    ]),
    ...arms(PALETTE.peach, 25),
    piece(
      "tail",
      ball(1, [0.24, 0.24, 0.16], [0, 0.5, -0.28]),
      PALETTE.woodBrown,
    ),
    piece(
      "hair_back",
      ball(2, [0.45, 0.4, 0.38], [0, 0.98, -0.08]),
      PALETTE.foxOrange,
    ),
    ...[-1, 1].map((x) =>
      piece(
        "hair_back",
        placed(drop(0.1, 0.5, 1), [x * 0.4, 1, 0.02], {
          turn: [0, 0, 180 + x * 8],
        }),
        PALETTE.foxOrange,
      ),
    ),
    // Her sun hat.
    piece(
      "hair",
      placed(star(8, 0.56, 0.54, 0.12), [0, 1.3, -0.04], { turn: [-90, 0, 0] }),
      PALETTE.cream,
    ),
    piece("hair", ball(1, [0.34, 0.24, 0.34], [0, 1.36, -0.04]), PALETTE.cream),
    piece(
      "hair",
      tube(0.365, 0.34, 0.08, 9).translate(0, 1.33, -0.04),
      PALETTE.barkBrown,
    ),
  ],
);

/** A flame that flickers, with its foot at this point. */
function flame(bone: string, [x, y, z]: Triple, size: number): Piece[] {
  return [
    piece(
      bone,
      drop(0.16 * size, 0.46 * size, 0.8).translate(x, y, z),
      PALETTE.foxOrange,
    ),
    piece(
      bone,
      drop(0.1 * size, 0.28 * size, 0.8).translate(
        x,
        y + 0.02 * size,
        z + 0.08 * size,
      ),
      PALETTE.sunnyYellow,
    ),
  ];
}

const EMBERPUP_TAIL: Triple = [0.08, 0.25, -0.24];
const EMBERPUP_EAR: Triple = [0.36, 1.32, 0];

export const EMBERPUP: CharacterDescription = {
  id: "emberpup",
  bones: {
    ...critterBones({ ear: EMBERPUP_EAR, eyes: EYES, tail: EMBERPUP_TAIL }),
    flame: { pivot: [0, 1.38, 0.05], parent: "head" },
    tail_flame: { pivot: EMBERPUP_TAIL, parent: "tail" },
  },
  pieces: () => [
    ...roundBody(PALETTE.cream, "furDetail"),
    piece(
      "tail",
      placed(capsule(0.08, 0.34), [0.2, 0.36, -0.36], { turn: [-35, 0, -35] }),
      "fur",
    ),
    ...flame("tail_flame", [0.32, 0.5, -0.47], 0.8),
    roundHead(),
    ...bothSides((side, x) => [
      piece(
        `ear_${side}`,
        placed(ball(1, [0.16, 0.32, 0.2], [0, 0, 0]), [x * 0.52, 1.08, 0], {
          turn: [0, 0, x * 14],
        }),
        "furDetail",
      ),
    ]),
    ...flame("flame", [0, 1.38, 0.05], 1),
    ...muzzle(PALETTE.cream),
    ...eyes(EYES),
  ],
};

const LEAFLING_TAIL: Triple = [0.05, 0.3, -0.24];
const LEAFLING_EAR: Triple = [0.36, 1.24, -0.02];

export const LEAFLING: CharacterDescription = {
  id: "leafling",
  bones: {
    ...critterBones({ ear: LEAFLING_EAR, eyes: EYES, tail: LEAFLING_TAIL }),
    sprout: { pivot: [0, 1.38, 0], parent: "head" },
  },
  pieces: () => [
    ...roundBody(PALETTE.cream, "furDetail"),
    piece(
      "tail",
      placed(drop(0.25, 0.85, 0.25), LEAFLING_TAIL, { turn: [-15, 0, -50] }),
      PALETTE.meadowGreen,
    ),
    roundHead([0.57, 0.42, 0.46]),
    ...pointedEars(LEAFLING_EAR, PALETTE.barkBrown, 35, [0.9, 0.75, 1]),
    piece(
      "sprout",
      tube(0.035, 0.03, 0.24, 5).translate(0, 1.36, 0),
      PALETTE.leafGreen,
    ),
    ...[-1, 1].map((x) =>
      piece(
        "sprout",
        placed(drop(0.13, 0.42, 0.35), [0, 1.57, 0], {
          turn: [-25, 0, x * -72],
        }),
        PALETTE.meadowGreen,
      ),
    ),
    ...muzzle(PALETTE.cream),
    ...eyes(EYES),
  ],
};

const PUDDLEFIN_TAIL: Triple = [0.08, 0.25, -0.22];
const PUDDLEFIN_FIN: Triple = [0.48, 0.97, -0.02];

export const PUDDLEFIN: CharacterDescription = {
  id: "puddlefin",
  bones: {
    ...critterBones({ ear: PUDDLEFIN_FIN, eyes: EYES, tail: PUDDLEFIN_TAIL }),
    tail_fin: { pivot: PUDDLEFIN_TAIL, parent: "tail" },
  },
  pieces: () => [
    ...roundBody(PALETTE.paleSlate, "furDetail"),
    piece(
      "tail",
      placed(cone(0.12, 0.6, 1), PUDDLEFIN_TAIL, { turn: [-65, 0, -35] }),
      "fur",
    ),
    ...[-1, 1].map((x) =>
      piece(
        "tail_fin",
        placed(drop(0.11, 0.36, 0.4), [0.28, 0.45, -0.6], {
          turn: [-40, 0, -20 + x * 35],
        }),
        PALETTE.skyCyan,
      ),
    ),
    roundHead(),
    // With this tip the head is a drop of water.
    piece("head", tube(0.38, 0.11, 0.38, 9).translate(0, 1.25, 0), "fur"),
    piece("head", cone(0.11, 0.17, 1).translate(0, 1.63, 0), "fur"),
    // Its ears are fins on its cheeks.
    ...bothSides((side, x) => [
      piece(
        `ear_${side}`,
        placed(star(7, 0.3, 0.24, 0.12), [x * 0.56, 0.97, -0.02], {
          turn: [0, x * -20, x * -90],
        }),
        PALETTE.skyCyan,
      ),
    ]),
    piece(
      "head",
      ball(1, [0.3, 0.17, 0.2], [0, 0.86, 0.34]),
      PALETTE.paleSlate,
    ),
    smile([0, 0.87, 0.54]),
    ...eyes(EYES),
  ],
};

const ZAPBUG_TAIL: Triple = [0, 0.26, -0.26];
const ZAPBUG_ANTENNA: Triple = [0.17, 1.36, 0.02];
const ZAPBUG_WING: Triple = [0.14, 0.46, -0.24];
const ZAPBUG_EYES: Triple = [0.2, 1.02, 0.46];

export const ZAPBUG: CharacterDescription = {
  id: "zapbug",
  bones: {
    ...critterBones({
      ear: ZAPBUG_ANTENNA,
      eyes: ZAPBUG_EYES,
      tail: ZAPBUG_TAIL,
    }),
    // Opposite axes, so that the wings go up and down together.
    wing_left: { pivot: mirrored(ZAPBUG_WING) },
    wing_right: { pivot: ZAPBUG_WING, turnAxis: [0, 0, -1] },
  },
  pieces: () => [
    ...roundBody(PALETTE.cream, "furDetail"),
    piece("tail", ball(0, [0.1, 0.1, 0.16], [0, 0.22, -0.34]), "furDetail"),
    ...bothSides((side, x) => [
      piece(
        `wing_${side}`,
        placed(drop(0.17, 0.62, 0.3), [x * 0.14, 0.46, -0.24], {
          turn: [-15, 0, x * -68],
        }),
        PALETTE.skyCyan,
      ),
      piece(
        `ear_${side}`,
        placed(tube(0.035, 0.03, 0.34, 5), [x * 0.17, 1.36, 0.02], {
          turn: [0, 0, x * -32],
        }),
        "furDetail",
      ),
      piece(
        `ear_${side}`,
        star(4, 0.18, 0.07, 0.14).translate(x * 0.37, 1.68, 0.02),
        PALETTE.sunnyYellow,
      ),
    ]),
    roundHead([0.51, 0.44, 0.46]),
    piece("head", ball(2, [0.4, 0.33, 0.2], [0, 0.97, 0.29]), PALETTE.cream),
    smile([0, 0.85, 0.46]),
    ...eyes(ZAPBUG_EYES),
  ],
};
