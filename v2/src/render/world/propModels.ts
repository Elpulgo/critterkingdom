import {
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three";
import { PALETTE, type PaletteColor } from "../palette";
import {
  ball,
  box,
  mergeParts,
  type Part,
  part,
  stone,
  trunk,
} from "./modelParts";
import {
  PROP_MODELS,
  type PropModel,
  type PropPlacement,
} from "./propPlacement";

const UP = new Vector3(0, 1, 0);

/** Where the lights of the awake Big Tree are: on the side of its viewer. */
const AWAKE_LIGHTS = [
  [-0.75, 4.5, 0.85],
  [0.35, 4.75, 0.75],
  [0.1, 3.5, 1.5],
  [-1.35, 3.05, 1.2],
  [1.45, 3.15, 1.25],
  [-0.45, 2.55, 1.5],
  [0.8, 2.3, 1.3],
] as const;

/**
 * The pieces of each model, in world units: one tile is 1 wide. A piece may
 * reach below the ground at y = 0, where it is cut off flat.
 */
const MODEL_PARTS: Readonly<Record<PropModel, () => Part[]>> = {
  tree: () => [
    part(trunk(0.13, 0.18, 0.8), PALETTE.woodBrown),
    part(ball(0.62).scale(1, 0.9, 1).translate(0, 1.2, 0), PALETTE.leafGreen),
    part(ball(0.42).translate(-0.06, 1.75, -0.04), PALETTE.meadowGreen),
  ],
  big_tree: () => [
    part(trunk(0.42, 0.62, 2), PALETTE.woodBrown),
    part(ball(1.5).scale(1, 0.85, 1).translate(0, 2.8, 0), PALETTE.leafGreen),
    part(ball(0.8).translate(1, 2.3, 0.5), PALETTE.leafGreen),
    part(ball(0.8).translate(-1, 2.2, 0.4), PALETTE.leafGreen),
    part(ball(1).translate(-0.2, 3.9, -0.1), PALETTE.meadowGreen),
  ],
  // The same trunk under a fuller, brighter crown with golden lights on it.
  big_tree_awake: () => [
    part(trunk(0.42, 0.62, 2), PALETTE.woodBrown),
    part(ball(1.6).scale(1, 0.9, 1).translate(0, 3, 0), PALETTE.leafGreen),
    part(ball(0.95).translate(1.1, 2.7, 0.5), PALETTE.meadowGreen),
    part(ball(0.95).translate(-1.1, 2.6, 0.4), PALETTE.meadowGreen),
    part(ball(1.15).translate(-0.2, 4.2, -0.1), PALETTE.meadowGreen),
    ...AWAKE_LIGHTS.map(([x, y, z]) =>
      part(stone(0.18).translate(x, y, z), PALETTE.sunnyYellow),
    ),
  ],
  bush: () => [
    part(ball(0.4).translate(0.06, 0.24, 0), PALETTE.leafGreen),
    part(ball(0.26).translate(-0.22, 0.18, 0.14), PALETTE.leafGreen),
    part(ball(0.2).translate(-0.06, 0.52, -0.02), PALETTE.meadowGreen),
  ],
  rock: () => [
    part(
      stone(0.42).scale(1, 0.8, 0.85).translate(0.04, 0.18, -0.04),
      PALETTE.coolGrey,
    ),
    part(stone(0.18).translate(-0.28, 0.08, 0.24), PALETTE.paleSlate),
  ],
  // As long as a tile is wide, so that fences side by side join up.
  fence: () => [
    ...[-0.3, 0.3].map((x) =>
      part(box(0.14, 0.7, 0.14).translate(x, 0, 0), PALETTE.woodBrown),
    ),
    ...[0.2, 0.45].map((y) =>
      part(box(1, 0.12, 0.06).translate(0, y, 0), PALETTE.lightTan),
    ),
  ],
  // The roof covers exactly 1 by 1, because a placement stretches the house to
  // the size of its rectangle. The door looks down the map, at the viewer.
  house: () => [
    part(box(0.88, 1.7, 0.88), PALETTE.cream),
    part(
      new ConeGeometry(Math.SQRT1_2, 1.6, 4)
        .rotateY(Math.PI / 4)
        .translate(0, 2.4, 0),
      PALETTE.rustRed,
    ),
    part(box(0.08, 0.9, 0.09).translate(0.25, 2.1, -0.1), PALETTE.coolGrey),
    part(box(0.15, 1.15, 0.02).translate(0, 0, 0.44), PALETTE.barkBrown),
    ...[-0.27, 0.27].map((x) =>
      part(box(0.14, 0.6, 0.02).translate(x, 0.65, 0.44), PALETTE.sunnyYellow),
    ),
  ],
  tuft: () => [
    part(blade(0.3), PALETTE.leafGreen),
    part(
      blade(0.24).rotateZ(0.45).translate(-0.07, 0, 0.03),
      PALETTE.leafGreen,
    ),
    part(
      blade(0.24).rotateZ(-0.45).translate(0.07, 0, 0.03),
      PALETTE.leafGreen,
    ),
  ],
  flower: () => [
    part(trunk(0.02, 0.025, 0.26), PALETTE.leafGreen),
    ...[0, 1, 2, 3, 4].map((petal) =>
      part(
        stone(0.075)
          .scale(1, 0.5, 1)
          .translate(0.09, 0.27, 0)
          .rotateY((petal * 2 * Math.PI) / 5),
        PALETTE.blossomPink,
      ),
    ),
    part(stone(0.06).translate(0, 0.3, 0), PALETTE.marigold),
  ],
  // The dark disc lies just above the rim, so that the pot looks open.
  pot: () => [
    part(ball(0.32).scale(1, 0.85, 1).translate(0, 0.25, 0), PALETTE.warmOchre),
    part(ring(0.17, 0.14).translate(0, 0.47, 0), PALETTE.warmOchre),
    part(ring(0.23, 0.07).translate(0, 0.58, 0), PALETTE.rustRed),
    part(ring(0.16, 0.01).translate(0, 0.62, 0), PALETTE.cocoa),
  ],
  // Covers 1 by 2 tiles, with the pillow at the far end.
  bed: () => [
    part(box(0.94, 0.9, 0.14).translate(0, 0, -0.9), PALETTE.woodBrown),
    part(box(0.94, 0.52, 0.12).translate(0, 0, 0.91), PALETTE.woodBrown),
    part(box(0.88, 0.24, 1.7), PALETTE.barkBrown),
    part(box(0.82, 0.42, 1.7), PALETTE.white),
    part(box(0.88, 0.48, 1.12).translate(0, 0, 0.28), PALETTE.pondBlue),
    part(box(0.89, 0.5, 0.16).translate(0, 0, -0.3), PALETTE.paleSlate),
    part(ball(0.3).scale(1, 0.4, 0.66).translate(0, 0.45, -0.6), PALETTE.cream),
  ],
  // Covers 2 by 1 tiles, with an apple on a plate and a mug.
  table: () => [
    ...[-0.78, 0.78].flatMap((x) =>
      [-0.28, 0.28].map((z) =>
        part(box(0.14, 0.56, 0.14).translate(x, 0, z), PALETTE.barkBrown),
      ),
    ),
    part(box(1.86, 0.12, 0.84).translate(0, 0.54, 0), PALETTE.woodBrown),
    part(ring(0.24, 0.03).translate(-0.4, 0.675, 0.05), PALETTE.white),
    part(stone(0.13).translate(-0.4, 0.79, 0.05), PALETTE.poppyRed),
    part(box(0.09, 0.03, 0.05).translate(-0.36, 0.91, 0.05), PALETTE.leafGreen),
    part(ring(0.11, 0.2).translate(0.42, 0.76, -0.05), PALETTE.pondBlue),
    part(
      box(0.09, 0.1, 0.04).translate(0.56, 0.71, -0.05),
      PALETTE.deepWaterBlue,
    ),
  ],
  // Covers 2 tiles side by side, and stands at their back, against the wall.
  shelf: () => [
    part(box(1.86, 1.5, 0.06).translate(0, 0, -0.45), PALETTE.barkBrown),
    ...[-0.93, 0.93].map((x) =>
      part(box(0.08, 1.56, 0.44).translate(x, 0, -0.26), PALETTE.woodBrown),
    ),
    ...[0, 0.5, 1, 1.5].map((y) =>
      part(box(1.86, 0.06, 0.42).translate(0, y, -0.26), PALETTE.woodBrown),
    ),
    book(-0.7, 0.06, 0.34, PALETTE.orchidPurple),
    book(-0.52, 0.06, 0.38, PALETTE.marigold),
    book(-0.34, 0.06, 0.3, PALETTE.blossomPink),
    book(0.3, 0.06, 0.36, PALETTE.leafGreen),
    book(0.48, 0.06, 0.32, PALETTE.poppyRed),
    book(0.66, 0.06, 0.38, PALETTE.pondBlue),
    book(-0.1, 0.56, 0.34, PALETTE.pondBlue),
    book(0.08, 0.56, 0.38, PALETTE.poppyRed),
    book(0.62, 0.56, 0.32, PALETTE.marigold),
    book(-0.7, 1.06, 0.36, PALETTE.poppyRed),
    book(-0.52, 1.06, 0.32, PALETTE.pondBlue),
    book(-0.34, 1.06, 0.38, PALETTE.leafGreen),
    book(0.5, 1.06, 0.36, PALETTE.orchidPurple),
    // A plant in a pot.
    part(ring(0.11, 0.16).translate(-0.5, 0.64, -0.2), PALETTE.rustRed),
    part(stone(0.14).translate(-0.5, 0.82, -0.2), PALETTE.leafGreen),
  ],
  // Covers 3 by 2 tiles. A critter walks over it, so all of it lies below the
  // ground shadow of a character, which is at 0.01; a thicker rug would hide it.
  rug: () => [
    part(box(2.9, 0.002, 1.9), PALETTE.berryCrimson),
    part(box(2.7, 0.004, 1.7), PALETTE.poppyRed),
    ...[-0.68, 0.68].map((z) =>
      part(box(2.4, 0.006, 0.06).translate(0, 0, z), PALETTE.cream),
    ),
    ...[-1.17, 1.17].map((x) =>
      part(box(0.06, 0.006, 1.3).translate(x, 0, 0), PALETTE.cream),
    ),
    ...[0, 1, 2, 3].map((petal) =>
      part(
        ring(0.17, 0.006)
          .translate(0.2, 0.003, 0)
          .rotateY((petal * Math.PI) / 2),
        PALETTE.marigold,
      ),
    ),
    part(ring(0.11, 0.008).translate(0, 0.004, 0), PALETTE.sunnyYellow),
  ],
  // The board is higher than a rock, because the beach has both in one cell.
  sign: () => [
    part(box(0.14, 1.1, 0.12), PALETTE.barkBrown),
    part(box(0.9, 0.5, 0.1).translate(0, 0.6, 0.08), PALETTE.woodBrown),
    part(box(0.6, 0.06, 0.02).translate(-0.05, 0.9, 0.14), PALETTE.barkBrown),
    part(box(0.68, 0.06, 0.02).translate(0, 0.75, 0.14), PALETTE.barkBrown),
  ],
  // All of it is behind the origin, which is on the bottom edge of a checkpoint:
  // a raised wall may begin there. The stem leans back, and the head looks up at
  // the camera.
  sunflower: () => [
    part(
      trunk(0.045, 0.06, 1.6).rotateX(-0.16).translate(0, 0, -0.1),
      PALETTE.leafGreen,
    ),
    ...[
      { side: -1, y: 0.62, z: -0.2 },
      { side: 1, y: 0.4, z: -0.17 },
    ].map(({ side, y, z }) =>
      part(
        stone(0.2)
          .scale(1, 0.25, 0.5)
          .rotateZ(side * 0.5)
          .translate(side * 0.2, y, z),
        PALETTE.leafGreen,
      ),
    ),
    ...sunflowerHead().map(({ geometry, color }) =>
      part(geometry.rotateX(0.9).translate(0, 1.62, -0.37), color),
    ),
  ],
};

/**
 * One mesh for each model that has placements, which draws all of them in one
 * call. The meshes share one material; each has a geometry of its own.
 */
export function buildPropMeshes(
  placements: readonly PropPlacement[],
): InstancedMesh[] {
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  return PROP_MODELS.flatMap((model) => {
    const ofModel = placements.filter((each) => each.model === model);
    if (ofModel.length === 0) {
      return [];
    }
    const mesh = new InstancedMesh(
      buildPropGeometry(model),
      material,
      ofModel.length,
    );
    mesh.name = model;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    showPlacements(mesh, ofModel);
    return [mesh];
  });
}

/**
 * Makes a mesh of buildPropMeshes draw its model at exactly these placements,
 * which can be no more than it was built with.
 */
export function showPlacements(
  mesh: InstancedMesh,
  placements: readonly PropPlacement[],
): void {
  placements.forEach((each, index) => mesh.setMatrixAt(index, matrixOf(each)));
  mesh.count = placements.length;
  mesh.instanceMatrix.needsUpdate = true;
  // three.js keeps these from the first time it needs them. It would leave out
  // a model that only now came to a place outside them.
  mesh.boundingBox = null;
  mesh.boundingSphere = null;
}

function matrixOf({ position, rotationY, scale }: PropPlacement): Matrix4 {
  return new Matrix4().compose(
    new Vector3(position.x, position.y, position.z),
    new Quaternion().setFromAxisAngle(UP, rotationY),
    new Vector3(scale.x, scale.y, scale.z),
  );
}

/** A model as one geometry with a colour for each vertex, standing on y = 0. */
export function buildPropGeometry(model: PropModel): BufferGeometry {
  return mergeParts(MODEL_PARTS[model]());
}

/** Two rings of eight petals around a brown heart, which face up. */
function sunflowerHead(): Part[] {
  const petals = (turn: number, y: number, color: PaletteColor) =>
    Array.from({ length: 8 }, (_, petal) =>
      part(
        stone(0.15)
          .scale(0.75, 0.3, 1.1)
          .translate(0, y, -0.3)
          .rotateY(((petal + turn) * Math.PI) / 4),
        color,
      ),
    );
  return [
    ...petals(0.5, -0.03, PALETTE.marigold),
    ...petals(0, 0, PALETTE.sunnyYellow),
    part(ring(0.21, 0.1), PALETTE.cocoa),
    part(ring(0.16, 0.14), PALETTE.barkBrown),
  ];
}

/** A short round slab around the origin. */
function ring(radius: number, height: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, height, 10);
}

/** A book of this height that stands on a board of the shelf. */
function book(x: number, y: number, height: number, color: PaletteColor): Part {
  return part(box(0.14, height, 0.26).translate(x, y, -0.24), color);
}

/** A blade of grass that starts at the ground. */
function blade(height: number): BufferGeometry {
  return new ConeGeometry(0.045, height, 3).translate(0, height / 2, 0);
}
