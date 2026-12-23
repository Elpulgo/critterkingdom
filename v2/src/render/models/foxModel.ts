import {
  Bone,
  type BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  MathUtils,
  MeshLambertMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { dir } from "../../rules/entity/facing";
import { PALETTE, type PaletteColor } from "../palette";
import type { CharacterState } from "../sprites/characterSprite";

/** The most triangles the 3D model of a playable critter may have. */
export const PLAYABLE_CRITTER_TRIANGLE_BUDGET = 1500;

/** What the fox does at one moment: the part of a sprite's state it can show. */
export type FoxState = Pick<
  CharacterState,
  "position" | "facing" | "walking" | "dtSeconds"
>;

export interface FoxModel {
  /** What to add to the scene: the fox and its ground shadow in one draw call. */
  readonly mesh: SkinnedMesh<BufferGeometry, MeshLambertMaterial>;
  /** Places and poses the fox for the next frame. */
  update(state: FoxState): void;
  /** Frees what the fox holds on the GPU. */
  dispose(): void;
}

type Triple = readonly [x: number, y: number, z: number];

/** The names of the sprite's parts, and `ground` for the shadow. */
type BoneName =
  | "ground"
  | "tail"
  | "body"
  | "foot_left"
  | "foot_right"
  | "head"
  | "ear_left"
  | "ear_right"
  | "muzzle"
  | "nose"
  | "eyes";

/**
 * The point each bone turns and squashes its pieces about, in world units from
 * the feet, and the bone it moves with. Left is the viewer's left when the fox
 * faces down, as in the sprite.
 */
const BONES: Readonly<
  Record<BoneName, { readonly pivot: Triple; readonly parent?: BoneName }>
> = {
  ground: { pivot: [0, 0, 0] },
  tail: { pivot: [0.08, 0.28, -0.2] },
  body: { pivot: [0, 0.06, 0] },
  foot_left: { pivot: [-0.19, 0, 0.1] },
  foot_right: { pivot: [0.19, 0, 0.1] },
  head: { pivot: [0, 0.6, 0] },
  ear_left: { pivot: [-0.28, 1.12, -0.02], parent: "head" },
  ear_right: { pivot: [0.28, 1.12, -0.02], parent: "head" },
  muzzle: { pivot: [0, 0.86, 0.4], parent: "head" },
  nose: { pivot: [0, 0.94, 0.62], parent: "head" },
  eyes: { pivot: [0, 1.06, 0.4], parent: "head" },
};

const BONE_NAMES = Object.keys(BONES) as BoneName[];

/** A piece of the fox in one flat colour, which moves with one bone. */
interface Piece {
  readonly bone: BoneName;
  readonly geometry: BufferGeometry;
  readonly color: PaletteColor;
  /** How solid each vertex is; all of them are if left out. */
  readonly alphas?: readonly number[];
}

/**
 * From the middle of the ground shadow to its rim, in world units. It fades all
 * the way out, so it must be wider than the body to show beside it.
 */
const SHADOW_RADIUS = { x: 0.6, z: 0.5 };

/** How solid the middle of the shadow is, as in v1. */
const SHADOW_ALPHA = 0.235;

/** Keeps the shadow from flickering through the ground, in world units. */
const SHADOW_HEIGHT = 0.01;

/** How far the head looks up, so that the high camera sees the face. */
const HEAD_TILT = MathUtils.degToRad(8);

/** Reaches from the feet past everything the fox can move. */
const BOUNDS_RADIUS = 2;

/** The motions of assets/data/rigs/fox.json: world pixels, degrees, seconds. */
const BREATHE = { size: 0.06, period: 2.4 };
const BOB = { size: 1, period: 0.3 };
const PATTER = { size: 1, period: 0.3, rightPhase: 0.5 };
const EAR_WIGGLE = { size: 5, period: 0.6 };
const TAIL_WIGGLE = { size: 12, period: 0.6, phase: 0.25 };

/**
 * Creates a fox built from round primitives, with the proportions of the
 * sprite: it stands on y = 0, and its front is towards positive z, which is
 * down the map. It costs one draw call.
 */
export function createFoxModel(): FoxModel {
  const bones = createBones();
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    // Only for the soft rim of the shadow; the fox itself is solid.
    transparent: true,
  });
  const mesh = new SkinnedMesh(buildGeometry(), material);
  mesh.name = "fox";
  mesh.receiveShadow = true;
  // three.js sorts by the middle of this sphere. At the feet, where a sprite has
  // its own, foxes and sprites cover each other in the right order.
  mesh.boundingSphere = new Sphere(new Vector3(), BOUNDS_RADIUS);

  mesh.add(...BONE_NAMES.map((name) => bones[name]).filter((b) => !b.parent));
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(BONE_NAMES.map((name) => bones[name]));
  mesh.bind(skeleton);
  bones.head.rotation.x = -HEAD_TILT;

  let walked = false;
  /** Since the fox last started or stopped walking. */
  let seconds = 0;

  return {
    mesh,
    update({ position, facing, walking, dtSeconds }) {
      const ahead = dir(facing);
      mesh.position.set(position.x, position.y, position.z);
      mesh.rotation.y = Math.atan2(ahead.x, ahead.y);
      seconds = walking === walked ? seconds + dtSeconds : dtSeconds;
      walked = walking;
      poseBones(bones, walking, seconds);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      skeleton.dispose();
    },
  };
}

/** The bones at rest, each below its parent. */
function createBones(): Record<BoneName, Bone> {
  const bones = Object.fromEntries(
    BONE_NAMES.map((name) => [name, new Bone()]),
  ) as Record<BoneName, Bone>;
  for (const name of BONE_NAMES) {
    const bone = bones[name];
    const { pivot, parent } = BONES[name];
    bone.name = name;
    bone.position.set(...pivot);
    if (parent) {
      bone.position.sub(new Vector3(...BONES[parent].pivot));
      bones[parent].add(bone);
    }
  }
  return bones;
}

/** Poses every bone that moves, some seconds into standing or walking. */
function poseBones(
  bones: Record<BoneName, Bone>,
  walking: boolean,
  seconds: number,
): void {
  const wave = (period: number, phase = 0) =>
    Math.sin(2 * Math.PI * (seconds / period + phase));
  const whenWalking = (amount: number) => (walking ? amount : 0);

  const breath = walking ? 0 : BREATHE.size * wave(BREATHE.period);
  bones.body.scale.set(1 - breath, 1 + breath, 1 - breath);

  // Everything on the head rises with it.
  const bob = BOB.size * Math.sin((Math.PI * seconds) / BOB.period) ** 2;
  for (const name of ["body", "head", "tail"] as const) {
    lift(bones, name, whenWalking(bob));
  }
  const left = Math.max(0, wave(PATTER.period));
  const right = Math.max(0, wave(PATTER.period, PATTER.rightPhase));
  lift(bones, "foot_left", whenWalking(PATTER.size * left));
  lift(bones, "foot_right", whenWalking(PATTER.size * right));

  const earTurn = EAR_WIGGLE.size * wave(EAR_WIGGLE.period);
  const tailTurn =
    TAIL_WIGGLE.size * wave(TAIL_WIGGLE.period, TAIL_WIGGLE.phase);
  // A sprite's positive turn is clockwise to the viewer, three.js's is not.
  bones.ear_left.rotation.z = -MathUtils.degToRad(whenWalking(earTurn));
  bones.ear_right.rotation.z = -MathUtils.degToRad(whenWalking(earTurn));
  // The tail points away from the viewer, so it wags from side to side.
  bones.tail.rotation.y = MathUtils.degToRad(whenWalking(tailTurn));
}

/** Puts a bone without a parent some world pixels above its place at rest. */
function lift(
  bones: Record<BoneName, Bone>,
  name: BoneName,
  worldPixels: number,
): void {
  bones[name].position.y =
    BONES[name].pivot[1] + worldPixels / WORLD_PIXELS_PER_UNIT;
}

/** The pieces in world units from the feet, taken from the sprite's drawing. */
function buildPieces(): Piece[] {
  const shadow = buildShadow();
  return [
    // First, so that the fox is drawn over it.
    { bone: "ground", color: PALETTE.ink, ...shadow },
    ...buildTail(),
    piece("body", ball(2, [0.34, 0.32, 0.3], [0, 0.36, 0]), PALETTE.foxOrange),
    piece("body", ball(1, [0.2, 0.2, 0.1], [0, 0.35, 0.22]), PALETTE.cream),
    piece(
      "foot_left",
      ball(1, [0.14, 0.1, 0.18], [-0.19, 0.07, 0.12]),
      PALETTE.warmOchre,
    ),
    piece(
      "foot_right",
      ball(1, [0.14, 0.1, 0.18], [0.19, 0.07, 0.12]),
      PALETTE.warmOchre,
    ),
    piece("head", ball(3, [0.53, 0.44, 0.46], [0, 1, 0]), PALETTE.foxOrange),
    ...buildEar("ear_left"),
    ...buildEar("ear_right"),
    piece("muzzle", ball(1, [0.3, 0.17, 0.24], [0, 0.86, 0.36]), PALETTE.cream),
    piece("nose", ball(0, [0.07, 0.05, 0.05], [0, 0.95, 0.58]), PALETTE.cocoa),
    ...[-0.23, 0.23].flatMap((x) => [
      piece("eyes", ball(1, [0.085, 0.11, 0.05], [x, 1.06, 0.4]), PALETTE.ink),
      piece(
        "eyes",
        ball(0, [0.035, 0.035, 0.02], [x - 0.03, 1.11, 0.445]),
        PALETTE.white,
      ),
    ]),
  ];
}

/** A bushy tail that curls out to the viewer's right, with a cream tip. */
function buildTail(): Piece[] {
  // Built along negative z from the pivot, then turned out and up.
  const place = (geometry: BufferGeometry) =>
    geometry
      .rotateX(MathUtils.degToRad(30))
      .rotateY(MathUtils.degToRad(-50))
      .translate(...BONES.tail.pivot);
  return [
    piece(
      "tail",
      place(ball(2, [0.2, 0.2, 0.36], [0, 0, -0.34])),
      PALETTE.foxOrange,
    ),
    piece(
      "tail",
      place(ball(1, [0.16, 0.16, 0.18], [0, 0, -0.6])),
      PALETTE.cream,
    ),
  ];
}

/** An ear with a blunt tip that leans outwards, pink on the inside. */
function buildEar(bone: "ear_left" | "ear_right"): Piece[] {
  const lean = MathUtils.degToRad(bone === "ear_left" ? 8 : -8);
  const place = (geometry: BufferGeometry) =>
    geometry.rotateZ(lean).translate(...BONES[bone].pivot);
  return [
    piece(bone, place(cone(0.2, 0.62, 0.55)), PALETTE.foxOrange),
    piece(
      bone,
      place(cone(0.13, 0.4, 0.4).translate(0, 0.13, 0.075)),
      PALETTE.blossomPink,
    ),
  ];
}

/** The soft ellipse under the feet: solid in the middle, clear at the rim. */
function buildShadow(): Pick<Piece, "geometry" | "alphas"> {
  // The first vertex of a CircleGeometry is its middle.
  const geometry = new CircleGeometry(1, 16)
    .rotateX(-Math.PI / 2)
    .scale(SHADOW_RADIUS.x, 1, SHADOW_RADIUS.z)
    .translate(0, SHADOW_HEIGHT, 0);
  const rim = geometry.getAttribute("position").count - 1;
  return { geometry, alphas: [SHADOW_ALPHA, ...Array<number>(rim).fill(0)] };
}

function piece(
  bone: BoneName,
  geometry: BufferGeometry,
  color: PaletteColor,
): Piece {
  return { bone, geometry, color };
}

/** A ball stretched to these radii. The more detail, the more faces. */
function ball(detail: number, radii: Triple, middle: Triple): BufferGeometry {
  return new IcosahedronGeometry(1, detail)
    .scale(...radii)
    .translate(...middle);
}

/** An upright cone with a round tip, standing on the origin. */
function cone(radius: number, height: number, depth: number): BufferGeometry {
  const profile = [
    [1, 0],
    [0.85, 0.4],
    [0.5, 0.87],
    [0, 1],
  ].map(([across, up]) => new Vector2(across * radius, up * height));
  return new LatheGeometry(profile, 7).scale(1, 1, depth);
}

/** All pieces as one geometry, with the colour and the bone of each vertex. */
function buildGeometry(): BufferGeometry {
  const merged = mergeGeometries(buildPieces().map(paintAndBind));
  const position = merged.getAttribute("position");
  // The feet reach a little below the ground, where they are cut off flat.
  for (let vertex = 0; vertex < position.count; vertex++) {
    position.setY(vertex, Math.max(0, position.getY(vertex)));
  }
  return merged;
}

function paintAndBind({ bone, geometry, color, alphas }: Piece) {
  // Primitives differ in having an index, and only alike ones can merge.
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  const { count } = flat.getAttribute("position");
  const corners = Array.from({ length: count }, (_, corner) => corner);
  // Color turns the hex number into the linear values three.js lights with.
  const rgb = new Color(color).toArray();
  const alphaOf = (corner: number) =>
    alphas?.[geometry.index?.getX(corner) ?? corner] ?? 1;
  return flat
    .setAttribute(
      "color",
      new Float32BufferAttribute(
        corners.flatMap((corner) => [...rgb, alphaOf(corner)]),
        4,
      ),
    )
    .setAttribute(
      "skinIndex",
      new Uint16BufferAttribute(
        corners.flatMap(() => [BONE_NAMES.indexOf(bone), 0, 0, 0]),
        4,
      ),
    )
    .setAttribute(
      "skinWeight",
      new Float32BufferAttribute(
        corners.flatMap(() => [1, 0, 0, 0]),
        4,
      ),
    );
}
