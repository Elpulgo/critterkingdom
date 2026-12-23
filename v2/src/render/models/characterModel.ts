import {
  Bone,
  type BufferGeometry,
  MathUtils,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from "three";
import { Animator } from "../../rules/anim/animator";
import {
  type Animation,
  type Character,
  type Motion,
  parseCharacter,
  staticCharacter,
} from "../../rules/anim/character";
import type { Face } from "../../rules/anim/face";
import { Layout } from "../../rules/anim/layout";
import { BLINK_CLOSED_SCALE_Y } from "../../rules/anim/motion";
import { type PartPose, WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { coatOf } from "../../rules/avatar/coats";
import { dir } from "../../rules/entity/facing";
import { Rect, Vec } from "../../rules/geom/geom";
import type { WorldPoint } from "../../rules/world/space";
import { PALETTE, type PaletteColor } from "../palette";
import type { CoatChoice } from "../sprites/atlas";
import type { CharacterState } from "../sprites/characterSprite";
import { type CoatColors, mergePieces, type Piece, type Triple } from "./kit";

/** A bone of a character. */
export interface BoneDescription {
  /**
   * The point the bone turns and squashes its pieces about, in world units from
   * the feet.
   */
  readonly pivot: Triple;
  /** The bone it moves with. */
  readonly parent?: string;
  /**
   * The axis that the motions turn it about, 1 long; forward if left out. A
   * positive turn is clockwise when the axis points at the viewer.
   */
  readonly turnAxis?: Triple;
}

/** How a character without a rig moves. */
export interface CharacterMotions {
  readonly idle: Animation;
  readonly walk: Animation;
}

/** What a character is built from. */
export interface CharacterDescription {
  /** For a playable critter also its species, which decides its first coat. */
  readonly id: string;
  /**
   * The bones by the names of the sprite's parts, and `ground` for the shadow.
   * Left is the viewer's left when the character faces down, as in the sprite.
   * There must be one for every part that the character's rig names. The `head`
   * looks up a little. The face shows either `eyes` or `eyes_happy`, either
   * `mouth` or `mouth_happy`, and `brows` only while it is the usual one.
   */
  readonly bones: Readonly<Record<string, BoneDescription>>;
  /** For a character that has no rig. A rig takes the place of these. */
  readonly motions?: CharacterMotions;
  /**
   * Makes the pieces, new ones at each call: a model owns its geometry. They
   * may reach a little below the ground, where they are cut off flat. Only a
   * playable critter has a coat, so only its pieces may be `fur` or `furDetail`.
   */
  pieces(): Piece[];
}

export interface CharacterModelOptions {
  /**
   * The coat of a playable critter; its first one if left out, or if the species
   * has no such coat.
   */
  readonly coat?: CoatChoice;
  /**
   * The parsed data/rigs/<id>.json that the character moves by. Without it the
   * character has the motions of its description, and holds still if there are
   * none.
   */
  readonly rig?: unknown;
}

export interface CharacterModel {
  /** What to add to the scene: character and ground shadow in one draw call. */
  readonly mesh: SkinnedMesh<BufferGeometry, MeshLambertMaterial>;
  /** Places and poses the character for the next frame. */
  update(state: CharacterState): void;
  /** The point just above the top of the character, as the last update posed it. */
  overhead(): WorldPoint;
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

/** Between the character and what is shown over its head, in world pixels. */
const OVERHEAD_GAP = 1;

/** The bone of the shadow. It stays on the ground, so no animation moves it. */
const GROUND = "ground";

/** Forward, so that a part leans to the character's sides. */
const DEFAULT_TURN_AXIS: Triple = [0, 0, 1];

/** A model turns to face any way, so its layout has only this view. */
const VIEW = "down";

/** A bone, and how it is placed on its parent at rest. */
interface PosableBone {
  readonly bone: Bone;
  readonly restPosition: Vector3;
  readonly restTurn: Quaternion;
  readonly turnAxis: Vector3;
}

type Bones = ReadonlyMap<string, PosableBone>;

/**
 * Creates a character from its description. It stands on y = 0, and its front is
 * towards positive z, which is down the map. It costs one draw call. Throws when
 * the description or the rig names a bone that the description does not define.
 */
export function createCharacterModel(
  description: CharacterDescription,
  { coat, rig }: CharacterModelOptions = {},
): CharacterModel {
  const animator = new Animator(readCharacter(description, rig));
  const bones = createBones(description);
  const names = [...bones.keys()];
  const geometry = mergePieces(
    description.pieces(),
    (name) => {
      boneOf(description, name);
      return names.indexOf(name);
    },
    coatColors(coat ?? { species: description.id, coatId: "" }),
  );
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

  /** Poses the bones as the animator has them now. */
  function pose(face: Face, lift: number) {
    const poses = animator.pose(VIEW);
    for (const each of poses) {
      const isRoot = description.bones[each.name].parent === undefined;
      const shown = showFace(each, face, bones);
      // What hangs on another bone rises with it.
      poseBone(bones.get(each.name)!, shown, isRoot ? lift : 0);
    }
    const flashes = poses.some(({ flash }) => flash > 0);
    material.emissive.set(flashes ? PALETTE.white : "black");
  }
  pose("default", 0);

  return {
    mesh,
    update({ position, facing, walking, action, face, lift, dtSeconds }) {
      const ahead = dir(facing);
      mesh.position.set(position.x, position.y, position.z);
      mesh.rotation.y = Math.atan2(ahead.x, ahead.y);

      animator.update(dtSeconds, walking);
      animator.setAction(action?.name, action?.seconds ?? 0);
      pose(face, lift);
    },
    overhead() {
      const { x, z } = mesh.position;
      const gap = OVERHEAD_GAP / WORLD_PIXELS_PER_UNIT;
      return { x, y: highestPoint(mesh) + gap, z };
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      skeleton.dispose();
    },
  };
}

function coatColors({ species, coatId }: CoatChoice): CoatColors {
  const { fur, outline } = coatOf(species, coatId);
  return { fur: inPalette(fur), furDetail: inPalette(outline) };
}

/** The rules cannot name a palette colour, so a coat has plain numbers. */
function inPalette(hex: number): PaletteColor {
  const color = Object.values(PALETTE).find((each) => each === hex);
  if (color === undefined) {
    throw new Error(`the palette has no colour #${hex.toString(16)}`);
  }
  return color;
}

/** The character that the animator poses, with a part for each bone. */
function readCharacter(
  { id, bones, motions }: CharacterDescription,
  rig: unknown,
): Character {
  const parts = Object.entries(bones)
    .filter(([name]) => name !== GROUND)
    .map(([name, { pivot }]) => ({
      name,
      // Only a drawing has an image and a box.
      image: "",
      box: new Rect(new Vec(0, 0), new Vec(0, 0)),
      pivot: new Vec(pivot[0], -pivot[1]).scale(WORLD_PIXELS_PER_UNIT),
    }));
  const layout = new Layout(1, new Map([[VIEW, { name: VIEW, parts }]]));
  const character =
    rig === undefined
      ? { ...staticCharacter(id, layout), ...motions }
      : parseCharacter(layout, rig);
  const names = parts.map(({ name }) => name);
  const read = (animation: Animation) =>
    animation.map((motion) => withoutCarried(motion, names, bones));
  return {
    ...character,
    idle: read(character.idle),
    walk: read(character.walk),
    swing: read(character.swing),
    hurt: read(character.hurt),
    nap: read(character.nap),
  };
}

/**
 * The motion without the bones that it moves already by moving a bone they hang
 * on. A rig names them all, because the parts of a drawing do not hang together.
 */
function withoutCarried(
  motion: Motion,
  allNames: readonly string[],
  bones: CharacterDescription["bones"],
): Motion {
  // No parts means all of them.
  const moved = motion.parts.length > 0 ? motion.parts : allNames;
  const isCarried = (name: string): boolean => {
    const { parent } = bones[name];
    return (
      parent !== undefined && (moved.includes(parent) || isCarried(parent))
    );
  };
  return { ...motion, parts: moved.filter((name) => !isCarried(name)) };
}

/** The bones at rest, each below its parent. */
function createBones(description: CharacterDescription): Bones {
  const bones = new Map<string, PosableBone>();
  for (const [name, each] of Object.entries(description.bones)) {
    const { pivot, parent, turnAxis = DEFAULT_TURN_AXIS } = each;
    const bone = new Bone();
    bone.name = name;
    bone.position.set(...pivot);
    if (parent !== undefined) {
      const from = boneOf(description, parent).pivot;
      bone.position.sub(new Vector3(...from));
    }
    const tilt = name === "head" ? -HEAD_TILT : 0;
    bones.set(name, {
      bone,
      restPosition: bone.position.clone(),
      restTurn: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt),
      turnAxis: new Vector3(...turnAxis),
    });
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
 * The pose with only the parts of the face that it shows: the others shrink to
 * nothing. A character without happy eyes or a happy mouth keeps its usual ones.
 */
function showFace(pose: PartPose, face: Face, bones: Bones): PartPose {
  if (!isShown(pose.name, face, bones)) {
    return { ...pose, scaleX: 0, scaleY: 0 };
  }
  // Eyes that a blink or a nap has shut already do not get any flatter.
  return pose.name === "eyes" && face === "closed"
    ? { ...pose, scaleY: Math.min(pose.scaleY, BLINK_CLOSED_SCALE_Y) }
    : pose;
}

function isShown(name: string, face: Face, bones: Bones): boolean {
  switch (name) {
    case "eyes":
    case "mouth":
      return face !== "happy" || !bones.has(`${name}_happy`);
    case "eyes_happy":
    case "mouth_happy":
      return face === "happy";
    // Only a grumpy character has them, and it furrows them on its usual face.
    case "brows":
      return face === "default";
    default:
      return true;
  }
}

/** Moves a bone from its place at rest, and lifts it by some world pixels. */
function poseBone(
  { bone, restPosition, restTurn, turnAxis }: PosableBone,
  { offset, turn, scaleX, scaleY }: PartPose,
  lift: number,
): void {
  // The y of a pose grows downwards.
  bone.position
    .set(offset.x, lift - offset.y, 0)
    .divideScalar(WORLD_PIXELS_PER_UNIT)
    .add(restPosition);
  // A pose turns clockwise, three.js counterclockwise.
  bone.quaternion.setFromAxisAngle(turnAxis, -turn).multiply(restTurn);
  bone.scale.set(scaleX, scaleY, scaleX);
}

/** How high the highest vertex is in the world, as the bones are posed now. */
function highestPoint(mesh: SkinnedMesh): number {
  mesh.updateWorldMatrix(true, true);
  const { bones, boneInverses } = mesh.skeleton;
  const toPosed = bones.map(({ matrixWorld }, i) =>
    new Matrix4().multiplyMatrices(matrixWorld, boneInverses[i]),
  );
  const { position, skinIndex } = mesh.geometry.attributes;
  const point = new Vector3();
  let highest = -Infinity;
  for (let vertex = 0; vertex < position.count; vertex++) {
    point
      .fromBufferAttribute(position, vertex)
      .applyMatrix4(toPosed[skinIndex.getX(vertex)]);
    highest = Math.max(highest, point.y);
  }
  return highest;
}
