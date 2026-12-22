import type { Layout } from "../anim/layout";
import { coatOf } from "./coats";

/**
 * The parts of a playable critter drawn in its coat. Every other part, such as
 * the eyes, muzzle and nose, keeps the colours it is drawn in.
 */
const FUR_PARTS: ReadonlySet<string> = new Set([
  "body",
  "head",
  "ear_left",
  "ear_right",
  "tail",
  "foot_left",
  "foot_right",
  "spines",
]);

/** A colour the fur of a species is drawn in. */
interface FurShade {
  /** As 0xrrggbb. */
  readonly colour: number;
  /** Where it lies on the blend from the coat's fur (0) to its outline (1). */
  readonly blend: number;
}

/**
 * The fur shades in a species' art besides its first coat's fur and outline.
 * The fox's feet, far ear, ear backs and a band on its tail are #d77643, too far
 * from the straight blend of its two colours to count as fur without this.
 */
const EXTRA_SHADES: ReadonlyMap<string, readonly FurShade[]> = new Map([
  ["fox", [{ colour: 0xd77643, blend: 0.42 }]],
]);

/**
 * How far, in 8-bit RGB units, a pixel may lie from the line between two fur
 * shades and still count as fur. It takes in the slightly off colours the art
 * export leaves at the edges of parts, but not eyes, bellies, inner ears, a
 * hedgehog's spines or its feet.
 */
const MAX_FUR_DISTANCE = 24;

type Rgb = readonly [red: number, green: number, blue: number];

/** The straight line in RGB from one fur shade to another. */
interface FurLine {
  readonly start: Rgb;
  /** From the start to the end. */
  readonly step: Rgb;
  readonly startBlend: number;
  readonly blendStep: number;
}

/**
 * An image of the species' art, as RGBA bytes, in the coat with the given id.
 * The art is drawn in the species' first coat, so a pixel close to that coat's
 * fur, its outline or a blend of them becomes the same blend of the chosen
 * coat's colours. It keeps its alpha, and any other pixel stays as it is.
 *
 * The given pixels are never changed. They are returned themselves for the
 * species' first coat, and for a coat or species coatOf does not know.
 */
export function recolour(
  pixels: Uint8ClampedArray,
  species: string,
  coatId: string,
): Uint8ClampedArray {
  const drawn = coatOf(species, "");
  const coat = coatOf(species, coatId);
  if (coat === drawn) {
    return pixels;
  }
  const lines = linesBetween([
    { colour: drawn.fur, blend: 0 },
    { colour: drawn.outline, blend: 1 },
    ...(EXTRA_SHADES.get(species) ?? []),
  ]);
  const fur = toRgb(coat.fur);
  const outline = toRgb(coat.outline);
  const recoloured = new Uint8ClampedArray(pixels);
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) {
      continue;
    }
    const blend = furBlend([pixels[i], pixels[i + 1], pixels[i + 2]], lines);
    if (blend === undefined) {
      continue;
    }
    for (let channel = 0; channel < 3; channel++) {
      recoloured[i + channel] = Math.round(
        fur[channel] + blend * (outline[channel] - fur[channel]),
      );
    }
  }
  return recoloured;
}

/** The file names of the images, in every view, that show the critter's fur. */
export function furImages(layout: Layout): Set<string> {
  return new Set(
    [...layout.views.values()]
      .flatMap(({ parts }) => parts)
      .filter(({ name }) => FUR_PARTS.has(name))
      .map(({ image }) => image),
  );
}

/** A line between every two of the shades. */
function linesBetween(shades: readonly FurShade[]): FurLine[] {
  return shades.flatMap((from, index) =>
    shades.slice(index + 1).map((to) => {
      const start = toRgb(from.colour);
      return {
        start,
        step: minus(toRgb(to.colour), start),
        startBlend: from.blend,
        blendStep: to.blend - from.blend,
      };
    }),
  );
}

/**
 * Where the colour falls on the blend from fur (0) to outline (1), read off the
 * nearest line. Undefined for a colour too far from every line to be fur.
 */
function furBlend(colour: Rgb, lines: readonly FurLine[]): number | undefined {
  let nearest = Infinity;
  let blend = 0;
  for (const { start, step, startBlend, blendStep } of lines) {
    const fromStart = minus(colour, start);
    const along = clamp01(dot(fromStart, step) / dot(step, step));
    const off = minus(fromStart, [
      along * step[0],
      along * step[1],
      along * step[2],
    ]);
    const distance = dot(off, off);
    if (distance < nearest) {
      nearest = distance;
      blend = startBlend + along * blendStep;
    }
  }
  return nearest <= MAX_FUR_DISTANCE ** 2 ? blend : undefined;
}

function toRgb(hex: number): Rgb {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

function minus(a: Rgb, b: Rgb): Rgb {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Rgb, b: Rgb): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
