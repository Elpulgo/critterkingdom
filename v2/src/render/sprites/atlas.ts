import type { Layout } from "../../rules/anim/layout";
import { furImages, recolour } from "../../rules/avatar/recolour";
import { Rect, Vec } from "../../rules/geom/geom";
import { PALETTE } from "../palette";

/** An image as RGBA bytes, row by row; its alpha is not multiplied in. */
export interface PixelImage {
  readonly pixels: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

/** Which colours a playable critter is drawn in; see coatOf. */
export interface CoatChoice {
  readonly species: string;
  readonly coatId: string;
}

/** Where images sit in an atlas, in its pixels. */
export interface Packing {
  readonly width: number;
  readonly height: number;
  /** One for every size, in the order of the sizes. */
  readonly rects: readonly Rect[];
}

/** All the part images of one character in a single image. */
export interface Atlas extends PixelImage {
  /**
   * Where each part image sits, by its file name. The outline lies outside the
   * rectangle, up to OUTLINE_PX from it, so a quad must be that much larger on
   * every side to show it.
   */
  readonly rects: ReadonlyMap<string, Rect>;
  /** Where the shadow blob sits; it has no outline. */
  readonly shadow: Rect;
}

/**
 * How far from a part its outline fades out, in atlas pixels. Part sheets have
 * 8 to a world pixel, so this is half a world pixel.
 */
export const OUTLINE_PX = 4;

/** Room for the outlines of two neighbouring images side by side. */
const PADDING = 2 * OUTLINE_PX;

/** v1's shadow under a critter, 10 by 4 world pixels, at 8 pixels to each. */
const SHADOW_SIZE = new Vec(80, 32);

/** The alpha of v1's shadows, which are black. */
const SHADOW_ALPHA = 0x3c;

/** How far from its middle (0) to its rim (1) the shadow starts to fade. */
const SHADOW_FADE_START = 0.5;

/** The outline's colour, the darkest of the palette, as red, green and blue. */
const INK = [PALETTE.ink >> 16, (PALETTE.ink >> 8) & 0xff, PALETTE.ink & 0xff];

/** The places an outline reaches from a pixel, and how strong it is there. */
const OUTLINE_REACH = outlineReach();

/**
 * Lays out rectangles of the given sizes, in whole pixels, at least padding
 * apart and at least padding from the edges. The width and the height are powers
 * of two, and the packing is as wide as it is high or wider.
 */
export function packAtlas(sizes: readonly Vec[], padding: number): Packing {
  const widest = Math.max(0, ...sizes.map(({ x }) => x));
  let width = powerOfTwoFrom(widest + 2 * padding);
  for (;;) {
    const { rects, bottom } = packRows(sizes, padding, width);
    const height = powerOfTwoFrom(bottom);
    if (height <= width) {
      return { width, height, rects };
    }
    width *= 2;
  }
}

/**
 * The image with a soft outline in the palette's darkest colour. It is
 * strongest beside the drawing and gone OUTLINE_PX away from it. Opaque pixels
 * keep their colour, and a half-transparent area gets no outline inside it. The
 * outline does not reach outside the image, so leave room for it. The given
 * pixels are not changed.
 */
export function addOutline(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const strengths = outlineStrengths(pixels, width, height);
  const outlined = new Uint8ClampedArray(pixels);
  strengths.forEach((outline, i) => {
    const alpha = pixels[i * 4 + 3];
    if (outline <= alpha) {
      return;
    }
    // The outline lies behind the drawing and raises the alpha to its own.
    const drawn = alpha / outline;
    INK.forEach((ink, channel) => {
      outlined[i * 4 + channel] = Math.round(
        drawn * pixels[i * 4 + channel] + (1 - drawn) * ink,
      );
    });
    outlined[i * 4 + 3] = outline;
  });
  return outlined;
}

/**
 * Puts every part image of the layout, in all its views, into one outlined
 * atlas with a shadow blob. With a coat, the images of the fur parts are
 * recoloured first; without one, as for a villager, all keep their colours.
 * Rows stay in the order the images have them, top first or bottom first.
 *
 * The images are by file name. Throws when one that the layout names is missing.
 */
export function buildAtlas(
  layout: Layout,
  images: ReadonlyMap<string, PixelImage>,
  options?: CoatChoice,
): Atlas {
  const parts = [...layout.views.values()].flatMap((view) => view.parts);
  const names = [...new Set(parts.map(({ image }) => image))];
  const drawings = names.map((name) => {
    const image = images.get(name);
    if (!image) {
      throw new Error(`no image ${name} for the atlas`);
    }
    return image;
  });
  const { width, height, rects } = packAtlas(
    [
      ...drawings.map((image) => new Vec(image.width, image.height)),
      SHADOW_SIZE,
    ],
    PADDING,
  );

  const fur = furImages(layout);
  const drawn = new Uint8ClampedArray(width * height * 4);
  drawings.forEach((image, i) => {
    const pixels =
      options && fur.has(names[i])
        ? recolour(image.pixels, options.species, options.coatId)
        : image.pixels;
    copyInto(drawn, width, { ...image, pixels }, rects[i].min);
  });

  const pixels = addOutline(drawn, width, height);
  const shadow = rects[names.length];
  drawShadow(pixels, width, shadow);
  return {
    pixels,
    width,
    height,
    rects: new Map(names.map((name, i) => [name, rects[i]])),
    shadow,
  };
}

/**
 * How strong the outline is at every pixel, as an alpha: the most that any drawn
 * pixel gives it. A pixel whose four neighbours are at least as opaque gives
 * nothing that they do not, so only the edges of the drawing are worked through.
 */
function outlineStrengths(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const alphaAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height
      ? 0
      : pixels[(y * width + x) * 4 + 3];
  const strengths = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = alphaAt(x, y);
      const isInside =
        alphaAt(x - 1, y) >= alpha &&
        alphaAt(x + 1, y) >= alpha &&
        alphaAt(x, y - 1) >= alpha &&
        alphaAt(x, y + 1) >= alpha;
      if (isInside) {
        continue;
      }
      for (const { dx, dy, strength } of OUTLINE_REACH) {
        const toX = x + dx;
        const toY = y + dy;
        if (toX >= 0 && toY >= 0 && toX < width && toY < height) {
          const to = toY * width + toX;
          strengths[to] = Math.max(strengths[to], alpha * strength);
        }
      }
    }
  }
  return strengths;
}

/** Fills rows from the top, the highest images first, so little is wasted. */
function packRows(
  sizes: readonly Vec[],
  padding: number,
  width: number,
): { rects: Rect[]; bottom: number } {
  const rects: Rect[] = [];
  const highestFirst = [...sizes.entries()].sort(([, a], [, b]) => b.y - a.y);
  let x = padding;
  let y = padding;
  let nextRow = padding;
  for (const [index, size] of highestFirst) {
    if (x + size.x + padding > width) {
      x = padding;
      y = nextRow;
    }
    const min = new Vec(x, y);
    rects[index] = new Rect(min, min.add(size));
    x += size.x + padding;
    nextRow = Math.max(nextRow, y + size.y + padding);
  }
  return { rects, bottom: nextRow };
}

/** The smallest power of two that is not below the value. */
function powerOfTwoFrom(value: number): number {
  let power = 1;
  while (power < value) {
    power *= 2;
  }
  return power;
}

function outlineReach(): { dx: number; dy: number; strength: number }[] {
  const reach = [];
  for (let dy = -OUTLINE_PX; dy <= OUTLINE_PX; dy++) {
    for (let dx = -OUTLINE_PX; dx <= OUTLINE_PX; dx++) {
      const strength = 1 - Math.hypot(dx, dy) / OUTLINE_PX;
      if (strength > 0) {
        reach.push({ dx, dy, strength });
      }
    }
  }
  return reach;
}

/** Copies the image into the target, which is targetWidth wide, at a point. */
function copyInto(
  target: Uint8ClampedArray,
  targetWidth: number,
  { pixels, width, height }: PixelImage,
  at: Vec,
): void {
  for (let row = 0; row < height; row++) {
    target.set(
      pixels.subarray(row * width * 4, (row + 1) * width * 4),
      ((at.y + row) * targetWidth + at.x) * 4,
    );
  }
}

/**
 * Draws a black ellipse that fills the rectangle and fades out toward its rim.
 * The pixels there must be blank, which is black already.
 */
function drawShadow(
  pixels: Uint8ClampedArray,
  width: number,
  { min, max }: Rect,
): void {
  const radius = max.sub(min).scale(0.5);
  for (let y = min.y; y < max.y; y++) {
    for (let x = min.x; x < max.x; x++) {
      const fromMiddle = Math.hypot(
        (x + 0.5 - min.x) / radius.x - 1,
        (y + 0.5 - min.y) / radius.y - 1,
      );
      const strength = (1 - fromMiddle) / (1 - SHADOW_FADE_START);
      pixels[(y * width + x) * 4 + 3] =
        SHADOW_ALPHA * Math.max(0, Math.min(1, strength));
    }
  }
}
