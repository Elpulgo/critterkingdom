import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE, type PaletteColor } from "../palette";
import {
  PROP_MODELS,
  type PropModel,
  type PropPlacement,
} from "./propPlacement";

/** A piece of a model in one flat colour. */
interface Part {
  readonly geometry: BufferGeometry;
  readonly color: PaletteColor;
}

const UP = new Vector3(0, 1, 0);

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
  const merged = mergeGeometries(
    MODEL_PARTS[model]().map(({ geometry, color }) => {
      // Primitives differ in having an index, and only alike ones can merge.
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      flat.deleteAttribute("uv");
      const { count } = flat.getAttribute("position");
      // Color turns the hex number into the linear values three.js lights with.
      const rgb = new Color(color).toArray();
      return flat.setAttribute(
        "color",
        new Float32BufferAttribute(Array(count).fill(rgb).flat(), 3),
      );
    }),
  );
  const position = merged.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex++) {
    position.setY(vertex, Math.max(0, position.getY(vertex)));
  }
  merged.computeVertexNormals();
  return merged;
}

function part(geometry: BufferGeometry, color: PaletteColor): Part {
  return { geometry, color };
}

/** A box with the middle of its underside on the origin. */
function box(width: number, height: number, depth: number): BufferGeometry {
  return new BoxGeometry(width, height, depth).translate(0, height / 2, 0);
}

/** An upright pole that starts at the ground. */
function trunk(top: number, bottom: number, height: number): BufferGeometry {
  return new CylinderGeometry(top, bottom, height, 7).translate(
    0,
    height / 2,
    0,
  );
}

/** A short round slab around the origin. */
function ring(radius: number, height: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, height, 10);
}

/** A blade of grass that starts at the ground. */
function blade(height: number): BufferGeometry {
  return new ConeGeometry(0.045, height, 3).translate(0, height / 2, 0);
}

/** A round shape for leaves, around the origin. */
function ball(radius: number): BufferGeometry {
  return new IcosahedronGeometry(radius, 1);
}

/** A rough shape with few faces, around the origin. */
function stone(radius: number): BufferGeometry {
  return new IcosahedronGeometry(radius, 0);
}
