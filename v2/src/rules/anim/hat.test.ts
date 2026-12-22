import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { hatPose } from "./hat";
import { applyPose, restPose } from "./pose";

/** A body and a head at rest, the head where the fox's down view has it. */
const body = restPose({
  name: "body",
  image: "down_body.png",
  box: new Rect(new Vec(-6, -12), new Vec(6, 0)),
  pivot: new Vec(0, -6),
});
const head = restPose({
  name: "head",
  image: "down_head.png",
  box: new Rect(new Vec(-9, -23.5), new Vec(9, -8.5)),
  pivot: new Vec(0, -9.5),
});

const hatSize = new Vec(16, 16);

describe("hatPose", () => {
  it("sits centred on top of the head with its bottom quarter over it", () => {
    const hat = hatPose([body, head], hatSize);
    // Centred on the head's middle x 0; the bottom edge 16/4 = 4 below the
    // head's top -23.5, the top 16 above that.
    expect(hat?.box).toEqual(new Rect(new Vec(-8, -35.5), new Vec(8, -19.5)));
    expect(hat?.pivot).toEqual(new Vec(0, -9.5));
  });

  it("moves, turns, squashes, flashes and mirrors with the head", () => {
    const moves = {
      offset: new Vec(1, -1),
      turn: Math.PI / 2,
      scaleX: 0.5,
      scaleY: 2,
      flash: 1,
      mirrored: true,
    };
    const hat = hatPose([body, { ...head, ...moves }], hatSize);
    if (!hat) {
      throw new Error("hatPose found no head");
    }
    expect(hat).toMatchObject(moves);
    // The middle of the hat's bottom edge, (0, -19.5), is 10 above the pivot.
    // Stretched by 2 it is 20 above, a quarter turn clockwise puts it 20 to the
    // right, (20, -9.5); the offset moves it to (21, -10.5) and mirroring to
    // (-21, -10.5): still on the head, which turned with it.
    const bottomMiddle = applyPose(hat, new Vec(0, -19.5));
    expect(bottomMiddle.x).toBeCloseTo(-21, 9);
    expect(bottomMiddle.y).toBeCloseTo(-10.5, 9);
  });

  it.each([
    { name: "no parts", poses: [] },
    { name: "a body only", poses: [body] },
  ])("gives a character with $name no hat", ({ poses }) => {
    expect(hatPose(poses, hatSize)).toBeUndefined();
  });
});
