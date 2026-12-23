import { PALETTE } from "../palette";
import type { CharacterDescription } from "./characterModel";
import {
  ball,
  ear,
  eyes,
  foot,
  groundShadow,
  piece,
  tail,
  type Triple,
} from "./kit";

const FOX_TAIL: Triple = [0.08, 0.28, -0.2];
const FOX_EAR_LEFT: Triple = [-0.28, 1.12, -0.02];
const FOX_EAR_RIGHT: Triple = [0.28, 1.12, -0.02];

/** The fox, with the proportions of its sprite. */
export const FOX: CharacterDescription = {
  id: "fox",
  bones: {
    ground: { pivot: [0, 0, 0] },
    // It points away from the viewer, so it wags from side to side.
    tail: { pivot: FOX_TAIL, turnAxis: [0, -1, 0] },
    body: { pivot: [0, 0.06, 0] },
    foot_left: { pivot: [-0.19, 0, 0.1] },
    foot_right: { pivot: [0.19, 0, 0.1] },
    head: { pivot: [0, 0.6, 0] },
    ear_left: { pivot: FOX_EAR_LEFT, parent: "head" },
    ear_right: { pivot: FOX_EAR_RIGHT, parent: "head" },
    muzzle: { pivot: [0, 0.86, 0.4], parent: "head" },
    nose: { pivot: [0, 0.94, 0.62], parent: "head" },
    eyes: { pivot: [0, 1.06, 0.4], parent: "head" },
    eyes_happy: { pivot: [0, 1.06, 0.4], parent: "head" },
  },
  pieces: () => [
    groundShadow("ground", 0.6, 0.5),
    ...tail("tail", {
      at: FOX_TAIL,
      color: PALETTE.foxOrange,
      tip: PALETTE.cream,
      up: 30,
      aside: 50,
    }),
    piece("body", ball(2, [0.34, 0.32, 0.3], [0, 0.36, 0]), PALETTE.foxOrange),
    piece("body", ball(1, [0.2, 0.2, 0.1], [0, 0.35, 0.22]), PALETTE.cream),
    foot("foot_left", [-0.19, 0.07, 0.12], PALETTE.warmOchre),
    foot("foot_right", [0.19, 0.07, 0.12], PALETTE.warmOchre),
    piece("head", ball(3, [0.53, 0.44, 0.46], [0, 1, 0]), PALETTE.foxOrange),
    ...ear("ear_left", {
      at: FOX_EAR_LEFT,
      color: PALETTE.foxOrange,
      inside: PALETTE.blossomPink,
      lean: 8,
    }),
    ...ear("ear_right", {
      at: FOX_EAR_RIGHT,
      color: PALETTE.foxOrange,
      inside: PALETTE.blossomPink,
      lean: -8,
    }),
    piece("muzzle", ball(1, [0.3, 0.17, 0.24], [0, 0.86, 0.36]), PALETTE.cream),
    piece("nose", ball(0, [0.07, 0.05, 0.05], [0, 0.95, 0.58]), PALETTE.cocoa),
    ...eyes([0.23, 1.06, 0.4]),
  ],
};
