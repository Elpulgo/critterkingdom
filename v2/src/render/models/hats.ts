/** The hats that a character can wear, with the shapes of their drawings. */
import {
  type BufferGeometry,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
} from "three";
import { PALETTE } from "../palette";
import {
  ball,
  cone,
  dome,
  mergePieces,
  type Piece,
  piece,
  placed,
  ring,
  star,
  type Triple,
  tube,
} from "./kit";

/** The bone that a hat sits on. */
export const HAT_BONE = "head";

/** How far a hat tips to the back, so that the high camera sees the face. */
const TIP_DEGREES = -8;

/**
 * The pieces of each hat, by its id in assets/data/items.json. A hat stands on the
 * origin with the middle of its opening, and the head may reach up into it.
 */
const HATS: Readonly<Record<string, () => Piece[]>> = {
  glow_hat: () => [
    part(cone(0.36, 0.66, 1, 8), PALETTE.sunnyYellow),
    part(tube(0.4, 0.37, 0.13, 9), PALETTE.marigold),
    // The bobble that glows, and the sparkles around it.
    part(ball(0, [0.12, 0.12, 0.12], [0, 0.7, 0]), PALETTE.white),
    ...(
      [
        [-24, 0.27, 0.325],
        [18, 0.4, 0.29],
        [64, 0.25, 0.33],
        [-70, 0.42, 0.28],
      ] as const
    ).map(([aside, y, out]) =>
      part(
        aroundHat(star(3, 0.05, 0.045, 0.05), [0, y, out], aside),
        PALETTE.skyCyan,
      ),
    ),
  ],
  grandmas_hat: () => [
    // The brim and its darker edge.
    part(tube(0.56, 0.55, 0.03, 10), PALETTE.woodBrown),
    part(tube(0.55, 0.3, 0.07, 10).translate(0, 0.03, 0), PALETTE.lightTan),
    part(dome(0.33, 0.42, 9), PALETTE.lightTan),
    part(tube(0.345, 0.335, 0.12, 9).translate(0, 0.05, 0), PALETTE.poppyRed),
    // A daisy on the band.
    part(
      aroundHat(star(5, 0.11, 0.07, 0.05), [0, 0.13, 0.36], 35),
      PALETTE.white,
    ),
    part(
      aroundHat(ball(0, [0.045, 0.045, 0.03], [0, 0, 0]), [0, 0.13, 0.385], 35),
      PALETTE.marigold,
    ),
  ],
  leaf_crown: () => [
    part(
      placed(ring(0.35, 0.09, 8), [0, 0.04, 0], { turn: [90, 0, 0] }),
      PALETTE.woodBrown,
    ),
    // The tallest leaf is at the front.
    ...[0, 72, 144, 216, 288].map((aside, i) =>
      part(
        aroundHat(
          placed(cone(0.17, i === 0 ? 0.48 : 0.4, 0.4, 4), [0, 0, 0], {
            turn: [12, 0, 0],
          }),
          [0, 0.03, 0.33],
          aside,
        ),
        i === 0 ? PALETTE.meadowGreen : PALETTE.leafGreen,
      ),
    ),
  ],
};

export type Hat = Mesh<BufferGeometry, MeshLambertMaterial>;

/**
 * Creates a hat to put on a head: one draw call, with a geometry and a material
 * of its own. Throws when there is no hat by that id.
 */
export function createHat(id: string): Hat {
  if (!Object.hasOwn(HATS, id)) {
    throw new Error(`there is no hat "${id}"`);
  }
  const geometry = mergePieces(HATS[id](), () => 0);
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  const hat = new Mesh(geometry, material);
  hat.name = id;
  hat.rotation.x = MathUtils.degToRad(TIP_DEGREES);
  hat.receiveShadow = true;
  return hat;
}

function part(geometry: BufferGeometry, color: Piece["color"]): Piece {
  return piece(HAT_BONE, geometry, color);
}

/** The shape at a point in front, and then turned about the hat to the right. */
function aroundHat(
  geometry: BufferGeometry,
  at: Triple,
  degrees: number,
): BufferGeometry {
  return placed(placed(geometry, at), [0, 0, 0], { turn: [0, degrees, 0] });
}
