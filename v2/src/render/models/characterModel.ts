import {
  Bone,
  type BufferGeometry,
  MathUtils,
  MeshLambertMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from "three";
import { WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { dir } from "../../rules/entity/facing";
import type { CharacterState } from "../sprites/characterSprite";
import { mergePieces, type Piece, type Triple } from "./kit";

/** A bone of a character. */
export interface BoneDescription {
  /**
   * The point the bone turns and squashes its pieces about, in world units from
   * the feet.
   */
  readonly pivot: Triple;
  /** The bone it moves with. */
  readonly parent?: string;
}

/** What a character is built from. */
export interface CharacterDescription {
  readonly id: string;
  /**
   * The bones by the names of the sprite's parts, and `ground` for the shadow.
   * Left is the viewer's left when the character faces down, as in the sprite.
   * The ones that `createCharacterModel` moves are `body`, `head`, `tail`,
   * `foot_left`, `foot_right`, `ear_left` and `ear_right`, where they exist.
   */
  readonly bones: Readonly<Record<string, BoneDescription>>;
  /**
   * Makes the pieces, new ones at each call: a model owns its geometry. They
   * may reach a little below the ground, where they are cut off flat.
   */
  pieces(): Piece[];
}

/** What a model does at one moment: the part of a sprite's state it can show. */
export type CharacterModelState = Pick<
  CharacterState,
  "position" | "facing" | "walking" | "dtSeconds"
>;

export interface CharacterModel {
  /** What to add to the scene: character and ground shadow in one draw call. */
  readonly mesh: SkinnedMesh<BufferGeometry, MeshLambertMaterial>;
  /** Places and poses the character for the next frame. */
  update(state: CharacterModelState): void;
  /** Frees what the character holds on the GPU. */
  dispose(): void;
}

/** How far the head looks up, so that the high camera sees the face. */
const HEAD_TILT = MathUtils.degToRad(8);

/**
 * Reaches from the feet past everything a character can move, in world units. A
 * boss, the tallest, is about 3 high.
 */
const BOUNDS_RADIUS = 4;

/** The motions of assets/data/rigs/fox.json: world pixels, degrees, seconds. */
const BREATHE = { size: 0.06, period: 2.4 };
const BOB = { size: 1, period: 0.3 };
const PATTER = { size: 1, period: 0.3, rightPhase: 0.5 };
const EAR_WIGGLE = { size: 5, period: 0.6 };
const TAIL_WIGGLE = { size: 12, period: 0.6, phase: 0.25 };

/** A bone, and how high above its parent it is at rest. */
interface PosableBone {
  readonly bone: Bone;
  readonly restY: number;
}

type Bones = ReadonlyMap<string, PosableBone>;

/**
 * Creates a character from its description. It stands on y = 0, and its front is
 * towards positive z, which is down the map. It costs one draw call. Throws when
 * the description names a bone that it does not define.
 */
export function createCharacterModel(
  description: CharacterDescription,
): CharacterModel {
  const bones = createBones(description);
  const names = [...bones.keys()];
  const geometry = mergePieces(description.pieces(), (name) => {
    boneOf(description, name);
    return names.indexOf(name);
  });
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    // Only for the soft rim of the shadow; the character itself is solid.
    transparent: true,
  });
  const mesh = new SkinnedMesh(geometry, material);
  mesh.name = description.id;
  mesh.receiveShadow = true;
  // three.js sorts by the middle of this sphere. At the feet, where a sprite has
  // its own, models and sprites cover each other in the right order.
  mesh.boundingSphere = new Sphere(new Vector3(), BOUNDS_RADIUS);

  const allBones = [...bones.values()].map(({ bone }) => bone);
  mesh.add(...allBones.filter(({ parent }) => !parent));
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(allBones);
  mesh.bind(skeleton);
  bones.get("head")?.bone.rotateX(-HEAD_TILT);

  let walked = false;
  /** Since the character last started or stopped walking. */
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
      geometry.dispose();
      material.dispose();
      skeleton.dispose();
    },
  };
}

/** The bones at rest, each below its parent. */
function createBones(description: CharacterDescription): Bones {
  const bones = new Map<string, PosableBone>();
  for (const [name, { pivot, parent }] of Object.entries(description.bones)) {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(...pivot);
    if (parent !== undefined) {
      const from = boneOf(description, parent).pivot;
      bone.position.sub(new Vector3(...from));
    }
    bones.set(name, { bone, restY: bone.position.y });
  }
  for (const [name, { bone }] of bones) {
    const { parent } = description.bones[name];
    if (parent !== undefined) {
      bones.get(parent)!.bone.add(bone);
    }
  }
  return bones;
}

function boneOf(
  { id, bones }: CharacterDescription,
  name: string,
): BoneDescription {
  if (!Object.hasOwn(bones, name)) {
    throw new Error(`the description of "${id}" defines no bone "${name}"`);
  }
  return bones[name];
}

/**
 * Poses every bone that moves and that the character has, some seconds into
 * standing or walking.
 */
function poseBones(bones: Bones, walking: boolean, seconds: number): void {
  const wave = (period: number, phase = 0) =>
    Math.sin(2 * Math.PI * (seconds / period + phase));
  const whenWalking = (amount: number) => (walking ? amount : 0);

  const breath = walking ? 0 : BREATHE.size * wave(BREATHE.period);
  bones.get("body")?.bone.scale.set(1 - breath, 1 + breath, 1 - breath);

  // Everything on the head rises with it.
  const bob = BOB.size * Math.sin((Math.PI * seconds) / BOB.period) ** 2;
  for (const name of ["body", "head", "tail"]) {
    lift(bones.get(name), whenWalking(bob));
  }
  const left = Math.max(0, wave(PATTER.period));
  const right = Math.max(0, wave(PATTER.period, PATTER.rightPhase));
  lift(bones.get("foot_left"), whenWalking(PATTER.size * left));
  lift(bones.get("foot_right"), whenWalking(PATTER.size * right));

  const earTurn = EAR_WIGGLE.size * wave(EAR_WIGGLE.period);
  const tailTurn =
    TAIL_WIGGLE.size * wave(TAIL_WIGGLE.period, TAIL_WIGGLE.phase);
  // A sprite's positive turn is clockwise to the viewer, three.js's is not.
  const earAngle = -MathUtils.degToRad(whenWalking(earTurn));
  bones.get("ear_left")?.bone.rotation.set(0, 0, earAngle);
  bones.get("ear_right")?.bone.rotation.set(0, 0, earAngle);
  // The tail points away from the viewer, so it wags from side to side.
  const tailAngle = MathUtils.degToRad(whenWalking(tailTurn));
  bones.get("tail")?.bone.rotation.set(0, tailAngle, 0);
}

/** Puts a bone some world pixels above its place at rest. */
function lift(posable: PosableBone | undefined, worldPixels: number): void {
  if (posable) {
    posable.bone.position.y =
      posable.restY + worldPixels / WORLD_PIXELS_PER_UNIT;
  }
}
