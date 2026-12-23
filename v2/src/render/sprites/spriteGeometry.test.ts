import { describe, expect, it } from "vitest";
import { type PartPose, restPose } from "../../rules/anim/pose";
import { Rect, Vec } from "../../rules/geom/geom";
import {
  createSpriteVertices,
  type Drawing,
  type SpriteVertices,
  uprightStretch,
  writeGroundQuad,
  writeUprightQuad,
} from "./spriteGeometry";

/** A drawing of 16 by 32 pixels in a sheet of 128 by 64. */
const drawing: Drawing = {
  image: new Rect(new Vec(8, 8), new Vec(24, 40)),
  sheet: { width: 128, height: 64 },
};

/** A picture at rest, 8 world pixels wide and 16 high, standing on the feet. */
const atRest = restPose({
  name: "picture",
  image: "",
  box: new Rect(new Vec(-4, -16), new Vec(4, 0)),
  pivot: new Vec(0, -8),
});

function writeUpright(
  pose: PartPose,
  options: { lift: number; stretch: number },
): SpriteVertices {
  const vertices = createSpriteVertices(1);
  writeUprightQuad(vertices, 0, pose, drawing, options);
  return vertices;
}

/** The places of the quad's top left, top right, bottom left and bottom right. */
function places({ positions }: SpriteVertices): number[][] {
  return [0, 3, 6, 9].map((at) => [...positions.subarray(at, at + 3)]);
}

/** What the quad's corners show, in the pixels of the sheet. */
function shown({ uvs }: SpriteVertices): number[][] {
  return [0, 2, 4, 6].map((at) => [uvs[at] * 128, uvs[at + 1] * 64]);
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

describe("an upright picture", () => {
  it("stands on the feet at a sixteenth of its size, stretched upward", () => {
    const vertices = writeUpright(atRest, { lift: 0, stretch: 2 });

    expectPlaces(places(vertices), [
      [-0.25, 2, 0],
      [0.25, 2, 0],
      [-0.25, 0, 0],
      [0.25, 0, 0],
    ]);
  });

  it("shows its part of the sheet, whose rows are bottom first", () => {
    const vertices = writeUpright(atRest, { lift: 0, stretch: 1 });

    expect(shown(vertices)).toEqual([
      [8, 40],
      [24, 40],
      [8, 8],
      [24, 8],
    ]);
  });

  it("is squashed, turned, moved and mirrored with the pose", () => {
    const pose = {
      ...atRest,
      scaleX: 2,
      scaleY: 0.5,
      turn: Math.PI / 2,
      offset: new Vec(1, -2),
      mirrored: true,
    };

    const vertices = writeUpright(pose, { lift: 0, stretch: 2 });

    // From the pivot the corners are 4 across and 8 up and down; squashed 8 and
    // 4; turned 4 across and 8 up and down.
    expectPlaces(places(vertices), [
      [-0.3125, 0.25, 0],
      [-0.3125, 2.25, 0],
      [0.1875, 0.25, 0],
      [0.1875, 2.25, 0],
    ]);
    // Mirrored, the drawing's right side comes first.
    expect(shown(vertices)).toEqual([
      [24, 40],
      [8, 40],
      [24, 8],
      [8, 8],
    ]);
  });

  it("is raised by the lift and by its own offset, both stretched", () => {
    const jumping = { ...atRest, offset: new Vec(0, -8) };

    const vertices = writeUpright(jumping, { lift: 16, stretch: 2 });

    // The lowest corner: up by 8 and by 16.
    expect(places(vertices)[2][1]).toBeCloseTo(3, 6);
  });
});

describe("a picture on the ground", () => {
  it("lies flat with its middle at the feet and its top away from the viewer", () => {
    const vertices = createSpriteVertices(1);

    writeGroundQuad(vertices, 0, new Vec(10, 4), drawing);

    expectPlaces(places(vertices), [
      [-0.3125, 0, -0.125],
      [0.3125, 0, -0.125],
      [-0.3125, 0, 0.125],
      [0.3125, 0, 0.125],
    ]);
    expect(shown(vertices)).toEqual([
      [8, 40],
      [24, 40],
      [8, 8],
      [24, 8],
    ]);
  });
});
