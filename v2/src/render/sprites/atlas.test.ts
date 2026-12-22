import { describe, expect, it } from "vitest";
import { parseLayout } from "../../rules/anim/layout";
import { type Rect, Vec } from "../../rules/geom/geom";
import { addOutline, buildAtlas, packAtlas, type PixelImage } from "./atlas";

/** An image of one row with these pixels, each given as 0xrrggbbaa. */
function row(...pixels: number[]): PixelImage {
  const bytes = pixels.flatMap((p) => [
    p >>> 24,
    (p >> 16) & 0xff,
    (p >> 8) & 0xff,
    p & 0xff,
  ]);
  return {
    pixels: new Uint8ClampedArray(bytes),
    width: pixels.length,
    height: 1,
  };
}

/** A see-through image with one square block of a colour, as 0xrrggbbaa. */
function block(
  width: number,
  height: number,
  at: { x: number; y: number; size: number; colour: number },
): PixelImage {
  const pixels = Array.from({ length: width * height }, (_, i) => {
    const x = (i % width) - at.x;
    const y = Math.floor(i / width) - at.y;
    const isInside = x >= 0 && x < at.size && y >= 0 && y < at.size;
    return isInside ? at.colour : 0;
  });
  return { ...row(...pixels), width, height };
}

/** The pixel of an image as [red, green, blue, alpha]. */
function pixelAt({ pixels, width }: PixelImage, x: number, y: number) {
  const at = (y * width + x) * 4;
  return [...pixels.subarray(at, at + 4)];
}

/** How far apart two rectangles are along the axis that separates them most. */
function gapBetween(a: Rect, b: Rect): number {
  return Math.max(
    a.min.x - b.max.x,
    b.min.x - a.max.x,
    a.min.y - b.max.y,
    b.min.y - a.max.y,
  );
}

describe("packAtlas", () => {
  it.each([
    {
      name: "images of many sizes",
      sizes: [
        new Vec(30, 10),
        new Vec(7, 50),
        new Vec(100, 3),
        new Vec(1, 1),
        new Vec(30, 10),
        new Vec(64, 64),
        new Vec(12, 41),
      ],
    },
    { name: "one image much higher than wide", sizes: [new Vec(2, 100)] },
    // Side by side they would reach the very edge of a width of 64.
    {
      name: "two images that only just miss the room for one row",
      sizes: [new Vec(24, 20), new Vec(24, 20)],
    },
  ])("keeps $name at their size and the padding apart", ({ sizes }) => {
    const padding = 8;

    const { width, height, rects } = packAtlas(sizes, padding);

    expect(rects.map(({ min, max }) => max.sub(min))).toEqual(sizes);
    rects.forEach((rect, i) => {
      expect(rect.min.x).toBeGreaterThanOrEqual(padding);
      expect(rect.min.y).toBeGreaterThanOrEqual(padding);
      expect(rect.max.x).toBeLessThanOrEqual(width - padding);
      expect(rect.max.y).toBeLessThanOrEqual(height - padding);
      for (const other of rects.slice(i + 1)) {
        expect(gapBetween(rect, other)).toBeGreaterThanOrEqual(padding);
      }
    });
    expect(width).toBeGreaterThanOrEqual(height);
    expect(Number.isInteger(Math.log2(width))).toBe(true);
    expect(Number.isInteger(Math.log2(height))).toBe(true);
  });
});

describe("addOutline", () => {
  /** The image with its outline. */
  function outlined({ pixels, width, height }: PixelImage): PixelImage {
    return { pixels: addOutline(pixels, width, height), width, height };
  }

  // The outline loses a quarter of 255 with each pixel: 191.25, 127.5, 63.75.
  it("fades from the darkest colour beside the drawing to nothing", () => {
    const art = row(0xf77622ff, 0, 0, 0, 0, 0);

    expect(outlined(art)).toEqual(
      row(0xf77622ff, 0x181425bf, 0x18142580, 0x18142540, 0, 0),
    );
    expect(art).toEqual(row(0xf77622ff, 0, 0, 0, 0, 0));
  });

  // For example, 165 is the pixel aslant from a corner: 255 × (1 - √2 / 4).
  it("goes evenly round a block and leaves the block itself alone", () => {
    const art = block(11, 11, { x: 4, y: 4, size: 3, colour: 0xf77622ff });

    const image = outlined(art);

    const alphas = Array.from({ length: 11 }, (_, y) =>
      Array.from({ length: 11 }, (_, x) => pixelAt(image, x, y)[3]),
    );
    expect(alphas).toEqual([
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 25, 53, 64, 64, 64, 53, 25, 0, 0],
      [0, 25, 75, 112, 128, 128, 128, 112, 75, 25, 0],
      [0, 53, 112, 165, 191, 191, 191, 165, 112, 53, 0],
      [0, 64, 128, 191, 255, 255, 255, 191, 128, 64, 0],
      [0, 64, 128, 191, 255, 255, 255, 191, 128, 64, 0],
      [0, 64, 128, 191, 255, 255, 255, 191, 128, 64, 0],
      [0, 53, 112, 165, 191, 191, 191, 165, 112, 53, 0],
      [0, 25, 75, 112, 128, 128, 128, 112, 75, 25, 0],
      [0, 0, 25, 53, 64, 64, 64, 53, 25, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ]);
    expect(pixelAt(image, 5, 5)).toEqual([0xf7, 0x76, 0x22, 255]);
  });

  it("does not darken the inside of a half-transparent wing", () => {
    const wing = block(3, 3, { x: 0, y: 0, size: 3, colour: 0xc0cbdc80 });

    expect(outlined(wing)).toEqual(wing);
  });

  it.each([
    { side: "left", x: 0, otherSide: 9 },
    { side: "right", x: 9, otherSide: 0 },
  ])(
    "does not come back on the other side of a drawing at the $side edge",
    ({ x, otherSide }) => {
      const image = outlined(
        block(10, 3, { x, y: 1, size: 1, colour: 0xffffffff }),
      );

      for (const y of [0, 1, 2]) {
        expect(pixelAt(image, otherSide, y)).toEqual([0, 0, 0, 0]);
      }
    },
  );

  // Beside an opaque pixel the outline is 191 strong. The soft edge covers 100
  // of that: 100/191 of white and 91/191 of #181425 is (145, 143, 151).
  it("lies behind the soft edge of a drawing", () => {
    expect(outlined(row(0xffffffff, 0xffffff64))).toEqual(
      row(0xffffffff, 0x918f97bf),
    );
  });
});

describe("buildAtlas", () => {
  const layout = parseLayout({
    pxPerWorldPixel: 8,
    views: {
      down: {
        parts: [
          { name: "body", image: "down_body.png" },
          { name: "eyes", image: "down_eyes.png" },
        ],
      },
      side: { parts: [{ name: "tail", image: "side_tail.png" }] },
    },
  });
  // The eyes are drawn in the fur's colour, so only their part tells them apart.
  const images = new Map([
    ["down_body.png", row(0xf77622ff, 0xbe4a2fff)],
    ["down_eyes.png", row(0xf77622ff)],
    ["side_tail.png", row(0xf77622ff, 0xf77622ff, 0xf77622ff)],
  ]);

  function pixelsOf(atlas: ReturnType<typeof buildAtlas>, name: string) {
    const { min, max } = atlas.rects.get(name)!;
    return Array.from({ length: max.x - min.x }, (_, x) =>
      pixelAt(atlas, min.x + x, min.y),
    );
  }

  it("recolours the fur of every view for the coat, but not the eyes", () => {
    const atlas = buildAtlas(layout, images, {
      species: "fox",
      coatId: "grey",
    });

    const fur = [0x8b, 0x9b, 0xb4, 255];
    const outline = [0x5a, 0x69, 0x88, 255];
    expect(pixelsOf(atlas, "down_body.png")).toEqual([fur, outline]);
    expect(pixelsOf(atlas, "side_tail.png")).toEqual([fur, fur, fur]);
    expect(pixelsOf(atlas, "down_eyes.png")).toEqual([[0xf7, 0x76, 0x22, 255]]);
  });

  it("keeps the drawn colours of a character without a coat", () => {
    const atlas = buildAtlas(layout, images);

    expect(pixelsOf(atlas, "down_body.png")).toEqual([
      [0xf7, 0x76, 0x22, 255],
      [0xbe, 0x4a, 0x2f, 255],
    ]);
  });

  it("holds a black shadow that fades out to its rim and has no outline", () => {
    const atlas = buildAtlas(layout, images);

    const { min, max } = atlas.shadow;
    const middle = min.add(max).scale(0.5);
    expect(pixelAt(atlas, middle.x, middle.y)).toEqual([0, 0, 0, 0x3c]);
    const [, , , nearRim] = pixelAt(atlas, max.x - 10, middle.y);
    expect(nearRim).toBeGreaterThan(0);
    expect(nearRim).toBeLessThan(0x3c);
    expect(pixelAt(atlas, min.x, min.y)).toEqual([0, 0, 0, 0]);
    expect(pixelAt(atlas, min.x - 1, middle.y)).toEqual([0, 0, 0, 0]);
  });

  it("names the part image that is missing", () => {
    expect(() =>
      buildAtlas(layout, new Map([["down_body.png", row(0xf77622ff)]])),
    ).toThrow("down_eyes.png");
  });
});
