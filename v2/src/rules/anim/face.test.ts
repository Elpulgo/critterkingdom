import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { posedTop, visibleParts } from "./face";
import type { Face } from "./face";
import { restPose } from "./pose";
import type { PartPose } from "./pose";

/** A part at rest, 10 wide and 10 tall, standing on the feet. */
function part(name: string): PartPose {
  return restPose({
    name,
    image: `down_${name}.png`,
    box: new Rect(new Vec(-5, -10), new Vec(5, 0)),
    pivot: new Vec(0, 0),
  });
}

const fullSheet = [
  "head",
  "eyes",
  "eyes_closed",
  "eyes_happy",
  "mouth",
  "mouth_happy",
  "brows",
];
const plainSheet = ["head", "eyes", "mouth", "brows"];

describe("visibleParts", () => {
  it.each<{ face: Face; sheet: string; parts: string[]; want: string[] }>([
    {
      face: "default",
      sheet: "every face part",
      parts: fullSheet,
      want: ["head", "eyes", "mouth", "brows"],
    },
    {
      face: "happy",
      sheet: "every face part",
      parts: fullSheet,
      want: ["head", "eyes", "mouth_happy"],
    },
    {
      face: "closed",
      sheet: "every face part",
      parts: fullSheet,
      want: ["head", "eyes_closed", "mouth"],
    },
    {
      face: "happy",
      sheet: "no mouth_happy",
      parts: plainSheet,
      want: ["head", "eyes", "mouth"],
    },
    {
      face: "closed",
      sheet: "no eyes_closed",
      parts: plainSheet,
      want: ["head", "eyes", "mouth"],
    },
  ])(
    "shows $want on a $face face of a sheet with $sheet",
    ({ face, parts, want }) => {
      const shown = visibleParts(parts.map(part), face);
      expect(shown.map(({ name }) => name)).toEqual(want);
    },
  );

  it("squashes the open eyes shut on a sheet without closed ones", () => {
    const [head, eyes] = visibleParts([part("head"), part("eyes")], "closed");
    expect(eyes?.scaleY).toBe(0.1);
    expect(head?.scaleY).toBe(1);
  });
});

describe("posedTop", () => {
  it.each<{ name: string; poses: PartPose[]; want: number }>([
    {
      name: "the left top corner of a part turned clockwise",
      // Turned 45 degrees about the feet, the corner (-5, -10) lands highest,
      // at -(5 + 10) / sqrt(2).
      poses: [part("tail"), { ...part("head"), turn: Math.PI / 4 }],
      want: -10.606601717798213,
    },
    {
      name: "the right top corner of a part turned the other way",
      poses: [part("tail"), { ...part("head"), turn: -Math.PI / 4 }],
      want: -10.606601717798213,
    },
    {
      name: "the drawn parts, not the closed and happy eyes above them",
      poses: [
        part("head"),
        { ...part("eyes_closed"), offset: new Vec(0, -4) },
        { ...part("eyes_happy"), offset: new Vec(0, -4) },
      ],
      want: -10,
    },
    { name: "the feet for a character without parts", poses: [], want: 0 },
  ])("is $name", ({ poses, want }) => {
    expect(posedTop(poses)).toBeCloseTo(want, 9);
  });
});
