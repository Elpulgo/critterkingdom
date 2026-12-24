/** The flat pictures shown with the model of a boss. */
import { MathUtils, type Object3D, type Texture } from "three";
import { restPose, WORLD_PIXELS_PER_UNIT } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  type Drawing,
  uprightStretch,
  WHOLE_IMAGE,
  writeUprightQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh } from "../sprites/spriteMesh";

/** The images of the pictures; they stay the caller's. */
export interface BossImages {
  /** Above a boss that can be hit, on the viewer's left. */
  readonly sweat: Texture;
  /** Above a boss that can be hit, on the viewer's right. */
  readonly sleep: Texture;
  /** A flower in full bloom, of which only the middle is shown around a friend. */
  readonly flowerBurst: Texture;
}

export interface BossPictures {
  /**
   * Shows the sweat and the sleep with their bottoms this high above the feet of
   * the boss, in world units, or takes them away.
   */
  showMarks(height: number | undefined): void;
  /** Shows the ring of flowers around the boss, or takes it away. */
  showFlowers(shown: boolean): void;
  /** Frees the geometries and the materials, but not the images. */
  dispose(): void;
}

// All of these are in world pixels as the camera sees them.
const MARK_SIZE = 8;
/** From the middle of the boss to the middle of each mark. */
const SWEAT_RIGHT = -10;
const SLEEP_RIGHT = 12;
const FLOWERS = 6;
const FLOWER_SIZE = 6;
/**
 * Half the width and half the height of the ring. It is about twice as large as in
 * v1, because the models are wider and lower than the drawings: a smaller ring
 * would hide the happy face.
 */
const RING = new Vec(20, 15);
/** How far the middle of the ring is above the feet. */
const RING_HEIGHT = 8;

/** The flower in the middle of the picture, as v1 cuts it out. */
const FLOWER: Drawing = {
  image: new Rect(new Vec(52, 52), new Vec(140, 140)),
  sheet: { width: 192, height: 192 },
};

/**
 * How much nearer the camera than they are the flowers count as, as a share of
 * their distance: enough to show in front of the boss that they are around.
 */
const FLOWER_DEPTH_PULL = 0.2;

const STRETCH = uprightStretch(MathUtils.degToRad(CAMERA_PITCH_DEGREES));

/**
 * Creates the pictures of the boss whose feet are at this object; none show yet.
 * The marks cost two draw calls while they show, and the flowers one. Create them
 * after the model of the boss, so that three.js draws them after it.
 */
export function createBossPictures(
  object: Object3D,
  { sweat, sleep, flowerBurst }: BossImages,
): BossPictures {
  const marks = [
    { sprite: createSpriteMesh(1, sweat), right: SWEAT_RIGHT },
    { sprite: createSpriteMesh(1, sleep), right: SLEEP_RIGHT },
  ];
  const flowers = createSpriteMesh(FLOWERS, flowerBurst, FLOWER_DEPTH_PULL);
  for (let i = 0; i < FLOWERS; i++) {
    const angle = (2 * Math.PI * i) / FLOWERS;
    const middle = new Vec(
      RING.x * Math.cos(angle),
      RING.y * Math.sin(angle) - RING_HEIGHT,
    );
    writeUprightQuad(
      flowers.vertices,
      i,
      squareAt(middle, FLOWER_SIZE),
      FLOWER,
      { lift: 0, stretch: STRETCH },
    );
  }
  flowers.showQuads(FLOWERS);

  const sprites = [...marks.map(({ sprite }) => sprite), flowers];
  sprites.forEach(({ mesh }) => (mesh.visible = false));
  object.add(...sprites.map(({ mesh }) => mesh));

  return {
    showMarks(height) {
      for (const { sprite, right } of marks) {
        sprite.mesh.visible = height !== undefined;
        if (height !== undefined) {
          // The quad gets stretched, and its bottom must stay at this height.
          const bottom = (height * WORLD_PIXELS_PER_UNIT) / STRETCH;
          const middle = new Vec(right, -bottom - MARK_SIZE / 2);
          writeUprightQuad(
            sprite.vertices,
            0,
            squareAt(middle, MARK_SIZE),
            WHOLE_IMAGE,
            { lift: 0, stretch: STRETCH },
          );
          sprite.showQuads(1);
        }
      }
    },
    showFlowers(shown) {
      flowers.mesh.visible = shown;
    },
    dispose() {
      sprites.forEach((sprite) => sprite.dispose());
    },
  };
}

/** A square picture about this point, in world pixels from the feet. */
function squareAt(middle: Vec, size: number) {
  const half = new Vec(size / 2, size / 2);
  const box = new Rect(middle.sub(half), middle.add(half));
  return restPose({ name: "picture", image: "", box, pivot: new Vec(0, 0) });
}
