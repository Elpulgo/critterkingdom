import { type Face, visibleParts } from "../../rules/anim/face";
import {
  applyPose,
  type PartPose,
  WORLD_PIXELS_PER_UNIT,
} from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import { type Atlas, OUTLINE_PX } from "./atlas";

const VERTICES_PER_QUAD = 4;

/**
 * The vertices of a character's quads, four to a quad: top left, top right,
 * bottom left and bottom right as the viewer sees a quad that is not turned,
 * the order of three.js's PlaneGeometry. Mirrored quads keep that order, so
 * every quad shows its front.
 */
export interface SpriteVertices {
  /**
   * Three numbers a vertex, in world units from the feet: x to the right, y up
   * and z toward the viewer.
   */
  readonly positions: Float32Array;
  /** Two numbers a vertex. V grows with the atlas's rows. */
  readonly uvs: Float32Array;
  /** How far a vertex's colour is blended toward white, from 0 to 1. */
  readonly flash: Float32Array;
}

export interface SpriteOptions {
  /** Flips the character about its feet, for the side view facing left. */
  readonly mirrored: boolean;
  readonly face: Face;
  /** How high the parts are above the ground, in world pixels. */
  readonly lift: number;
  /** How much taller than drawn the parts stand; see uprightStretch. */
  readonly stretch: number;
  /** In world pixels. */
  readonly shadowWidth: number;
}

/**
 * How much taller an upright sprite must stand to show at its drawn height to a
 * camera that looks down by this angle, which must be less than a quarter turn.
 */
export function uprightStretch(pitchRadians: number): number {
  return 1 / Math.cos(pitchRadians);
}

/**
 * How much deeper than drawn a quad that lies on the ground must be to show at
 * its drawn height to a camera that looks down by this angle, which must not be
 * 0: a camera level with the ground sees it from the side.
 */
export function groundStretch(pitchRadians: number): number {
  return 1 / Math.sin(Math.abs(pitchRadians));
}

/** Room for a number of quads: the shadow's and one for each part. */
export function createSpriteVertices(quads: number): SpriteVertices {
  const vertices = quads * VERTICES_PER_QUAD;
  return {
    positions: new Float32Array(vertices * 3),
    uvs: new Float32Array(vertices * 2),
    flash: new Float32Array(vertices),
  };
}

/**
 * Writes the quads of a posed character: first its shadow, flat on the ground at
 * the feet, then the parts that the face shows, in drawing order. Returns how
 * many quads that are; the target keeps what it held after them. The target
 * needs room for a quad for every pose and one more.
 *
 * The rows of the atlas must be bottom first, as the asset loader's images have
 * them. A part's quad includes its outline, so it is a little larger than the
 * part's box.
 *
 * The shadow lies in the plane of the ground, and feet drawn toward the viewer
 * reach a little below it, so the material must bring the sprite nearer in the
 * depth test, or the ground hides them. See DEPTH_PULL in spriteMesh.ts.
 *
 * Throws when the atlas lacks the image of a part.
 */
export function writeSpriteVertices(
  target: SpriteVertices,
  poses: readonly PartPose[],
  atlas: Atlas,
  { mirrored, face, lift, stretch, shadowWidth }: SpriteOptions,
): number {
  writeShadow(target, atlas, shadowWidth);
  const parts = visibleParts(poses, face);
  parts.forEach((part, i) => {
    const image = atlas.rects.get(part.image);
    if (!image) {
      throw new Error(`no image ${part.image} in the atlas`);
    }
    writeUprightQuad(
      target,
      i + 1,
      {
        ...part,
        box: outlinedBox(part.box, image),
        mirrored: part.mirrored !== mirrored,
      },
      { image: image.inset(-OUTLINE_PX), sheet: atlas },
      { lift, stretch },
    );
  });
  return parts.length + 1;
}

/** Writes the first quad, as deep as the shadow's drawing is high. */
function writeShadow(
  target: SpriteVertices,
  atlas: Atlas,
  shadowWidth: number,
): void {
  const drawn = atlas.shadow.max.sub(atlas.shadow.min);
  const size = new Vec(shadowWidth, (shadowWidth * drawn.y) / drawn.x);
  writeGroundQuad(target, 0, size, { image: atlas.shadow, sheet: atlas });
}

/** What a quad shows: a rectangle of an image whose rows are bottom first. */
export interface Drawing {
  /** In the pixels of the sheet. */
  readonly image: Rect;
  readonly sheet: { readonly width: number; readonly height: number };
}

/** All of an image, whatever its size in pixels. */
export const WHOLE_IMAGE: Drawing = {
  image: new Rect(new Vec(0, 0), new Vec(1, 1)),
  sheet: { width: 1, height: 1 },
};

/** Writes a quad that stands upright, where the pose puts the corners of its box. */
export function writeUprightQuad(
  target: SpriteVertices,
  index: number,
  pose: PartPose,
  drawing: Drawing,
  { lift, stretch }: Pick<SpriteOptions, "lift" | "stretch">,
): void {
  const { mirrored, flash } = pose;
  writeQuad(target, index, drawing, {
    place: (right, bottom) => {
      const { x, y } = applyPose(pose, cornerOf(pose.box, right, bottom));
      return [
        x / WORLD_PIXELS_PER_UNIT,
        ((lift - y) / WORLD_PIXELS_PER_UNIT) * stretch,
        0,
      ];
    },
    mirrored,
    flash,
  });
}

/**
 * Writes a quad that lies flat on the ground with its middle at the feet. Its
 * size, in world pixels, is its width and its depth.
 */
export function writeGroundQuad(
  target: SpriteVertices,
  index: number,
  size: Vec,
  drawing: Drawing,
): void {
  const { x, y } = size.scale(1 / 2 / WORLD_PIXELS_PER_UNIT);
  writeQuad(target, index, drawing, {
    place: (right, bottom) => [right ? x : -x, 0, bottom ? y : -y],
    mirrored: false,
    flash: 0,
  });
}

/**
 * The part's box, in world pixels, grown by the outline round its image. An
 * image can be a pixel or two larger or smaller than its box, and is stretched
 * to fit it.
 */
function outlinedBox(box: Rect, image: Rect): Rect {
  const boxSize = box.max.sub(box.min);
  const imageSize = image.max.sub(image.min);
  const outline = new Vec(
    (OUTLINE_PX * boxSize.x) / imageSize.x,
    (OUTLINE_PX * boxSize.y) / imageSize.y,
  );
  return new Rect(box.min.sub(outline), box.max.add(outline));
}

interface QuadPlace {
  /** Where a corner of the drawing goes, in world units from the feet. */
  readonly place: (right: boolean, bottom: boolean) => [number, number, number];
  /** Whether the drawing's right side is on the viewer's left. */
  readonly mirrored: boolean;
  readonly flash: number;
}

function writeQuad(
  target: SpriteVertices,
  index: number,
  { image, sheet }: Drawing,
  { place, mirrored, flash }: QuadPlace,
): void {
  for (let i = 0; i < VERTICES_PER_QUAD; i++) {
    const vertex = index * VERTICES_PER_QUAD + i;
    const right = (i % 2 === 1) !== mirrored;
    const bottom = i >= 2;
    // The sheet's rows are bottom first, so a drawing's bottom has the least y.
    const { x, y } = cornerOf(image, right, !bottom);
    target.positions.set(place(right, bottom), vertex * 3);
    target.uvs.set([x / sheet.width, y / sheet.height], vertex * 2);
    target.flash[vertex] = flash;
  }
}

/** The corner with the largest x if right, and with the largest y if bottom. */
function cornerOf({ min, max }: Rect, right: boolean, bottom: boolean): Vec {
  return new Vec(right ? max.x : min.x, bottom ? max.y : min.y);
}
