import {
  applyPose,
  type PartPose,
  WORLD_PIXELS_PER_UNIT,
} from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";

const VERTICES_PER_QUAD = 4;

/**
 * The vertices of flat pictures, four to a quad: top left, top right, bottom left
 * and bottom right as the viewer sees a quad that is not turned, the order of
 * three.js's PlaneGeometry. Mirrored quads keep that order, so every quad shows
 * its front.
 */
export interface SpriteVertices {
  /**
   * Three numbers a vertex, in world units from the feet: x to the right, y up
   * and z toward the viewer.
   */
  readonly positions: Float32Array;
  /** Two numbers a vertex. V grows with the rows of the image. */
  readonly uvs: Float32Array;
}

export interface UprightOptions {
  /** How high the picture is above the ground, in world pixels. */
  readonly lift: number;
  /** How much taller than drawn it stands; see uprightStretch. */
  readonly stretch: number;
}

/**
 * How much taller an upright picture must stand to show at its drawn height to a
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

/** Room for a number of quads. */
export function createSpriteVertices(quads: number): SpriteVertices {
  const vertices = quads * VERTICES_PER_QUAD;
  return {
    positions: new Float32Array(vertices * 3),
    uvs: new Float32Array(vertices * 2),
  };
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
  { lift, stretch }: UprightOptions,
): void {
  writeQuad(target, index, drawing, {
    place: (right, bottom) => {
      const { x, y } = applyPose(pose, cornerOf(pose.box, right, bottom));
      return [
        x / WORLD_PIXELS_PER_UNIT,
        ((lift - y) / WORLD_PIXELS_PER_UNIT) * stretch,
        0,
      ];
    },
    mirrored: pose.mirrored,
  });
}

/**
 * Writes a quad that lies flat on the ground with its middle at the feet, or this
 * far to the right of them and toward the viewer. Its size is its width and its
 * depth. Both are in world pixels.
 */
export function writeGroundQuad(
  target: SpriteVertices,
  index: number,
  size: Vec,
  drawing: Drawing,
  middle = new Vec(0, 0),
): void {
  const { x, y } = size.scale(1 / 2 / WORLD_PIXELS_PER_UNIT);
  const at = middle.scale(1 / WORLD_PIXELS_PER_UNIT);
  writeQuad(target, index, drawing, {
    place: (right, bottom) => [
      at.x + (right ? x : -x),
      0,
      at.y + (bottom ? y : -y),
    ],
    mirrored: false,
  });
}

interface QuadPlace {
  /** Where a corner of the drawing goes, in world units from the feet. */
  readonly place: (right: boolean, bottom: boolean) => [number, number, number];
  /** Whether the drawing's right side is on the viewer's left. */
  readonly mirrored: boolean;
}

function writeQuad(
  target: SpriteVertices,
  index: number,
  { image, sheet }: Drawing,
  { place, mirrored }: QuadPlace,
): void {
  for (let i = 0; i < VERTICES_PER_QUAD; i++) {
    const vertex = index * VERTICES_PER_QUAD + i;
    const right = (i % 2 === 1) !== mirrored;
    const bottom = i >= 2;
    // The sheet's rows are bottom first, so a drawing's bottom has the least y.
    const { x, y } = cornerOf(image, right, !bottom);
    target.positions.set(place(right, bottom), vertex * 3);
    target.uvs.set([x / sheet.width, y / sheet.height], vertex * 2);
  }
}

/** The corner with the largest x if right, and with the largest y if bottom. */
function cornerOf({ min, max }: Rect, right: boolean, bottom: boolean): Vec {
  return new Vec(right ? max.x : min.x, bottom ? max.y : min.y);
}
