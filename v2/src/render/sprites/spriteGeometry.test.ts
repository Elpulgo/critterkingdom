import { describe, expect, it } from "vitest";
import { type PartPose, restPose } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import type { Atlas } from "./atlas";
import {
  createSpriteVertices,
  type SpriteOptions,
  type SpriteVertices,
  uprightStretch,
  writeSpriteVertices,
} from "./spriteGeometry";

/**
 * An atlas of 128 by 64 pixels with an image of 16 by 32 for each name, from
 * left to right, and a shadow of 20 by 8. Its pixels do not matter here.
 */
function atlasOf(...images: string[]): Atlas {
  const rects = images.map((image, i): [string, Rect] => {
    const min = new Vec(8 + 24 * i, 8);
    return [image, new Rect(min, min.add(new Vec(16, 32)))];
  });
  return {
    pixels: new Uint8ClampedArray(128 * 64 * 4),
    width: 128,
    height: 64,
    rects: new Map(rects),
    shadow: new Rect(new Vec(8, 48), new Vec(28, 56)),
  };
}

/**
 * A part at rest, 8 wide and 16 high, standing on the feet. Its image has 2
 * pixels to a world pixel, so the outline of 4 pixels reaches 2 world pixels
 * outside the box.
 */
function part(name: string): PartPose {
  return restPose({
    name,
    image: `${name}.png`,
    box: new Rect(new Vec(-4, -16), new Vec(4, 0)),
    pivot: new Vec(0, -8),
  });
}

const plain: SpriteOptions = {
  mirrored: false,
  face: "default",
  lift: 0,
  stretch: 1,
  shadowWidth: 10,
};

/** Writes the parts, and returns how many quads there are and their numbers. */
function write(poses: PartPose[], options: Partial<SpriteOptions> = {}) {
  const vertices = createSpriteVertices(poses.length + 1);
  const atlas = atlasOf(...poses.map(({ image }) => image));
  const quads = writeSpriteVertices(vertices, poses, atlas, {
    ...plain,
    ...options,
  });
  return { quads, vertices };
}

/** The places of a quad's top left, top right, bottom left and bottom right. */
function places({ positions }: SpriteVertices, quad: number): number[][] {
  return [0, 1, 2, 3].map((corner) => {
    const at = (quad * 4 + corner) * 3;
    return [...positions.subarray(at, at + 3)];
  });
}

/** What a quad's corners show, in the pixels of the atlas of 128 by 64. */
function shown({ uvs }: SpriteVertices, quad: number): number[][] {
  return [0, 1, 2, 3].map((corner) => {
    const at = (quad * 4 + corner) * 2;
    return [uvs[at] * 128, uvs[at + 1] * 64];
  });
}

/** Expects these places, up to rounding; -0 counts as 0. */
function expectPlaces(got: number[][], want: number[][]): void {
  got.flat().forEach((value, i) => {
    expect(value, `number ${i}`).toBeCloseTo(want.flat()[i], 6);
  });
}

describe("uprightStretch", () => {
  it("doubles the height for a camera that looks 60 degrees down", () => {
    expect(uprightStretch(Math.PI / 3)).toBeCloseTo(2, 9);
  });
});

describe("the quad of a part", () => {
  it("stands on the feet at a sixteenth of its size, stretched upward", () => {
    const { vertices } = write([part("body")], { stretch: 2 });

    // The box with its outline goes from (-6, -18) to (6, 2) world pixels.
    expectPlaces(places(vertices, 1), [
      [-0.375, 2.25, 0],
      [0.375, 2.25, 0],
      [-0.375, -0.25, 0],
      [0.375, -0.25, 0],
    ]);
  });

  it("shows the part's image and its outline, from a bottom-first atlas", () => {
    const { vertices } = write([part("body")]);

    expect(shown(vertices, 1)).toEqual([
      [4, 44],
      [28, 44],
      [4, 4],
      [28, 4],
    ]);
  });

  // An image drawn larger than its box is shrunk to it, outline and all.
  it("fits the image into the part's box", () => {
    const small = {
      ...part("body"),
      box: new Rect(new Vec(-2, -16), new Vec(2, 0)),
    };

    const { vertices } = write([small]);

    expectPlaces(places(vertices, 1), [
      [-0.1875, 1.125, 0],
      [0.1875, 1.125, 0],
      [-0.1875, -0.125, 0],
      [0.1875, -0.125, 0],
    ]);
  });

  it("is squashed, turned, moved and mirrored with the pose", () => {
    const pose = {
      ...part("body"),
      scaleX: 2,
      scaleY: 0.5,
      turn: Math.PI / 2,
      offset: new Vec(1, -2),
    };

    const { vertices } = write([pose], { mirrored: true, stretch: 2 });

    // From the pivot the outlined corners are 6 across and 10 up and down;
    // squashed 12 and 5; turned 5 across and 12 up and down.
    expectPlaces(places(vertices, 1), [
      [-0.375, -0.25, 0],
      [-0.375, 2.75, 0],
      [0.25, -0.25, 0],
      [0.25, 2.75, 0],
    ]);
    // Mirrored, the image's right side comes first.
    expect(shown(vertices, 1)).toEqual([
      [28, 44],
      [4, 44],
      [28, 4],
      [4, 4],
    ]);
  });

  it("is white on all four corners while its part flashes", () => {
    const { vertices } = write([part("body"), { ...part("head"), flash: 1 }]);

    expect([...vertices.flash]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  });
});

describe("the quads of a character", () => {
  it("start with a shadow that stays at the feet when the parts are lifted", () => {
    const jumping = { ...part("body"), offset: new Vec(0, -8) };

    const { vertices } = write([jumping], { lift: 16, stretch: 2 });

    // 10 by 4 world pixels, in the shape of the atlas's shadow.
    expectPlaces(places(vertices, 0), [
      [-0.3125, 0, -0.125],
      [0.3125, 0, -0.125],
      [-0.3125, 0, 0.125],
      [0.3125, 0, 0.125],
    ]);
    expect(shown(vertices, 0)).toEqual([
      [8, 56],
      [28, 56],
      [8, 48],
      [28, 48],
    ]);
    // The part's lowest corner: 2 below the feet, up by 8 and by 16.
    expect(places(vertices, 1)[2][1]).toBeCloseTo(2.75, 6);
  });

  it("show the parts of the face in drawing order and leave out the others", () => {
    const names = ["head", "eyes", "eyes_closed", "brows"];

    const { quads, vertices } = write(names.map(part), { face: "closed" });

    // The shadow, the head and the closed eyes.
    expect(quads).toBe(3);
    expect(shown(vertices, 1)[0]).toEqual([4, 44]);
    expect(shown(vertices, 2)[0]).toEqual([52, 44]);
  });

  // The front of a triangle is where its corners go round anticlockwise.
  it.each([false, true])(
    "all show their front to the viewer, mirrored: %s",
    (mirrored) => {
      const { vertices } = write([part("body")], { mirrored });

      const [topLeft, topRight, bottomLeft] = places(vertices, 1);
      expect(topRight[0]).toBeGreaterThan(topLeft[0]);
      expect(topLeft[1]).toBeGreaterThan(bottomLeft[1]);
    },
  );
});
