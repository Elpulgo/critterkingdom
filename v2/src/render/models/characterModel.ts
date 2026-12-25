import {
  Bone,
  Box3,
  type BufferGeometry,
  Group,
  MathUtils,
  Matrix4,
  MeshLambertMaterial,
  type Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  type Texture,
  Vector3,
} from "three";
import { type ActionName, Animator } from "../../rules/anim/animator";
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
import { dir, type Facing } from "../../rules/entity/facing";
import { Rect, Vec } from "../../rules/geom/geom";
import type { WorldPoint } from "../../rules/world/space";
import { PALETTE, type PaletteColor } from "../palette";
import { createHat, type Hat, HAT_BONE } from "./hats";
import { type CoatColors, mergePieces, type Piece, type Triple } from "./kit";
import { createEffect, createEmote } from "./pictures";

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

/** How a character moves while each action plays, on top of idle and walk. */
export type CharacterActions = Readonly<Record<ActionName, Animation>>;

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
  /** For each action that its rig, if it has one, does not animate. */
  readonly actions?: CharacterActions;
  /**
   * Where the middle of a hat's opening is, in world units from the feet; a little
   * below the top of the head if left out.
   */
  readonly hatAt?: Triple;
  /**
   * Makes the pieces, new ones at each call: a model owns its geometry. They
   * may reach a little below the ground, where they are cut off flat. Only a
   * playable critter has a coat, so only its pieces may be `fur` or `furDetail`.
   */
  pieces(): Piece[];
}

/** Which colours a playable critter has; see coatOf. */
export interface CoatChoice {
  readonly species: string;
  readonly coatId: string;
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
   * none. An action that the rig does not animate comes from the description too.
   */
  readonly rig?: unknown;
}

/** What a character does and shows at one moment. */
export interface CharacterState {
  /** Where the feet are, or the ground below them when the character is lifted. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  readonly walking: boolean;
  /** What plays on top of idle and walk, and how many seconds into it. */
  readonly action?: { readonly name: ActionName; readonly seconds: number };
  readonly face: Face;
  /** How high the character is above the ground, in world pixels. */
  readonly lift: number;
  /**
   * How large the character is, about its feet and with its hat and its shadow;
   * its usual size of 1 if left out.
   */
  readonly scale?: { readonly width: number; readonly height: number };
  /**
   * How white the character and its hat are, from 0 for their own colours, as if
   * left out, to 1 for all white. An action can make them whiter.
   */
  readonly whiteness?: number;
  /**
   * Turns the character, but not its shadow, clockwise as seen from its front: by
   * turn radians, about the point this many world units above its feet. Upright if
   * left out.
   */
  readonly spin?: { readonly turn: number; readonly height: number };
  /** How far the animations advance; 0 for a frame without a new tick. */
  readonly dtSeconds: number;
}

export interface CharacterModel {
  /** What to add to the scene. */
  readonly object: Object3D;
  /** The character with its ground shadow, which are one draw call. */
  readonly mesh: SkinnedMesh<BufferGeometry, MeshLambertMaterial>;
  /** Places and poses the character for the next frame. */
  update(state: CharacterState): void;
  /**
   * The point just above the top of the character and its hat, as the last update
   * posed it.
   */
  overhead(): WorldPoint;
  /**
   * Puts the hat with this id on the character's head, or takes its hat off. A
   * character without a `head` bone shows none. Throws when there is no such hat.
   * A hat, an emote and an effect each cost one more draw call while they show.
   */
  setHat(id: string | undefined): void;
  /**
   * Shows an emote above the character, or takes it away. Its texture and that of
   * an effect come from the asset loader, and the model never frees them.
   */
  setEmote(texture: Texture | undefined): void;
  /**
   * Shows a square effect of this size, in world pixels, or takes it away. It
   * lies on the ground with its middle at the feet, also when the character is
   * lifted.
   */
  setEffect(texture: Texture | undefined, sizeWorldPixels: number): void;
  /**
   * Frees what the character holds on the GPU, with its hat but without the
   * textures of its emote and its effect.
   */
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

/** How far a head reaches up into a hat, in world units. */
const HAT_DEPTH = 0.12;

const USUAL_SIZE = { width: 1, height: 1 };

/** The bone of the shadow. It stays on the ground, so no animation moves it. */
const GROUND = "ground";

/** Forward, so that a part leans to the character's sides. */
const DEFAULT_TURN_AXIS: Triple = [0, 0, 1];

const FORWARD = new Vector3(...DEFAULT_TURN_AXIS);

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
 * towards positive z, which is down the map. It costs one draw call, and one more
 * for each of a hat, an emote and an effect while they show. Throws when the
 * description or the rig names a bone that the description does not define.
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
  // three.js sorts by the middle of this sphere. At the feet, where an item's
  // picture has its own, characters and items cover each other in the right order.
  mesh.boundingSphere = new Sphere(new Vector3(), BOUNDS_RADIUS);

  const allBones = [...bones.values()].map(({ bone }) => bone);
  mesh.add(...allBones.filter(({ parent }) => !parent));
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(allBones);
  mesh.bind(skeleton);

  const object = new Group();
  object.add(mesh);
  // Created after the mesh and in this order, so three.js draws them after it.
  const effect = createEffect(object);
  const emote = createEmote(object);
  let hat: Hat | undefined;

  function takeHatOff() {
    hat?.removeFromParent();
    hat?.geometry.dispose();
    hat?.material.dispose();
    hat = undefined;
  }

  /**
   * Poses the bones as the animator has them now, turned by spin, and whitens the
   * colours.
   */
  function pose(
    face: Face,
    lift: number,
    whiteness: number,
    spin?: CharacterState["spin"],
  ) {
    const poses = animator.pose(VIEW);
    for (const each of poses) {
      const isRoot = description.bones[each.name].parent === undefined;
      const shown = showFace(each, face, bones);
      // What hangs on another bone rises with it.
      const posable = bones.get(each.name)!;
      poseBone(posable, shown, isRoot ? lift : 0);
      if (spin && isRoot) {
        const centre = spin.height + lift / WORLD_PIXELS_PER_UNIT;
        spinBone(posable.bone, spin.turn, centre);
      }
    }
    const white = Math.max(whiteness, ...poses.map(({ flash }) => flash));
    for (const each of [material, hat?.material]) {
      each?.emissive.set(PALETTE.white).multiplyScalar(white);
    }
  }
  pose("default", 0, 0);

  /** Puts the emote over the character as it is posed now. */
  function placeEmote() {
    if (emote.isShown()) {
      emote.placeAbove(highestPoint(mesh, hat) - object.position.y);
    }
  }

  return {
    object,
    mesh,
    update(state) {
      const { position, facing, walking, action, face, lift, dtSeconds } =
        state;
      const { scale = USUAL_SIZE, whiteness = 0, spin } = state;
      const ahead = dir(facing);
      object.position.set(position.x, position.y, position.z);
      mesh.rotation.y = Math.atan2(ahead.x, ahead.y);
      mesh.scale.set(scale.width, scale.height, scale.width);

      animator.update(dtSeconds, walking);
      animator.setAction(action?.name, action?.seconds ?? 0);
      // The mesh scales the lift and the height of the spin too.
      pose(
        face,
        lift / scale.height,
        whiteness,
        spin && { ...spin, height: spin.height / scale.height },
      );
      placeEmote();
    },
    overhead() {
      const { x, z } = object.position;
      const gap = OVERHEAD_GAP / WORLD_PIXELS_PER_UNIT;
      return { x, y: highestPoint(mesh, hat) + gap, z };
    },
    setHat(id) {
      takeHatOff();
      const head = bones.get(HAT_BONE);
      if (id !== undefined && head) {
        hat = createHat(id);
        const { pivot } = description.bones[HAT_BONE];
        hat.position
          .copy(hatPlace(description, geometry, names))
          .sub(new Vector3(...pivot));
        head.bone.add(hat);
      }
      placeEmote();
    },
    setEmote(texture) {
      emote.setTexture(texture);
      placeEmote();
    },
    setEffect(texture, sizeWorldPixels) {
      effect.setSize(sizeWorldPixels);
      effect.setTexture(texture);
    },
    dispose() {
      takeHatOff();
      effect.dispose();
      emote.dispose();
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
  { id, bones, motions, actions }: CharacterDescription,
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
  const readAction = (name: ActionName) => {
    const ofRig = character[name];
    return read(ofRig.length > 0 ? ofRig : (actions?.[name] ?? []));
  };
  return {
    ...character,
    idle: read(character.idle),
    walk: read(character.walk),
    swing: readAction("swing"),
    hurt: readAction("hurt"),
    nap: readAction("nap"),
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

/** Turns a posed bone clockwise about the forward axis at this height. */
function spinBone(bone: Bone, turn: number, height: number): void {
  const centre = new Vector3(0, height, 0);
  const spun = new Quaternion().setFromAxisAngle(FORWARD, -turn);
  bone.position.sub(centre).applyQuaternion(spun).add(centre);
  bone.quaternion.premultiply(spun);
}

/**
 * Where the middle of a hat's opening is when the character is at rest: a little
 * below the highest point of its head. A head without a neck of its own is only
 * the face on another bone, so then that bone is the head.
 */
function hatPlace(
  { bones, hatAt }: CharacterDescription,
  geometry: BufferGeometry,
  names: readonly string[],
): Vector3 {
  if (hatAt) {
    return new Vector3(...hatAt);
  }
  const headBones = [HAT_BONE, bones[HAT_BONE].parent].map((name) =>
    names.indexOf(name ?? HAT_BONE),
  );
  const { position, skinIndex } = geometry.attributes;
  const point = new Vector3();
  const top = new Vector3(0, -Infinity, 0);
  for (let vertex = 0; vertex < position.count; vertex++) {
    point.fromBufferAttribute(position, vertex);
    if (headBones.includes(skinIndex.getX(vertex)) && point.y > top.y) {
      top.copy(point);
    }
  }
  return new Vector3(0, top.y - HAT_DEPTH, top.z);
}

/**
 * How high the highest vertex of a character or its hat is in the world, as the
 * bones are posed now.
 */
function highestPoint(mesh: SkinnedMesh, hat: Hat | undefined): number {
  mesh.updateWorldMatrix(true, true);
  const { bones, boneInverses } = mesh.skeleton;
  const toPosed = bones.map(({ matrixWorld }, i) =>
    new Matrix4().multiplyMatrices(matrixWorld, boneInverses[i]),
  );
  const { position, skinIndex } = mesh.geometry.attributes;
  const point = new Vector3();
  let highest = hat ? new Box3().setFromObject(hat, true).max.y : -Infinity;
  for (let vertex = 0; vertex < position.count; vertex++) {
    point
      .fromBufferAttribute(position, vertex)
      .applyMatrix4(toPosed[skinIndex.getX(vertex)]);
    highest = Math.max(highest, point.y);
  }
  return highest;
}
