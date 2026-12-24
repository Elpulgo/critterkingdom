import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { hudLayout, type HudLayout } from "./hudLayout";

describe("hudLayout", () => {
  it.each<{
    name: string;
    width: number;
    height: number;
    maxPetals: number;
    want: HudLayout;
  }>([
    {
      name: "a tablet in landscape",
      width: 1024,
      height: 768,
      maxPetals: 3,
      want: {
        petals: new Rect(new Vec(12, 12), new Vec(116, 44)),
        paw: new Rect(new Vec(900, 644), new Vec(996, 740)),
        backpack: new Rect(new Vec(948, 12), new Vec(1012, 76)),
        settings: new Rect(new Vec(948, 84), new Vec(1012, 148)),
        tracker: new Rect(new Vec(12, 52), new Vec(252, 116)),
      },
    },
    {
      name: "a narrow phone, where the tracker ends 8 pixels before the backpack",
      width: 320,
      height: 568,
      maxPetals: 5,
      want: {
        petals: new Rect(new Vec(12, 12), new Vec(188, 44)),
        paw: new Rect(new Vec(196, 444), new Vec(292, 540)),
        backpack: new Rect(new Vec(244, 12), new Vec(308, 76)),
        settings: new Rect(new Vec(244, 84), new Vec(308, 148)),
        tracker: new Rect(new Vec(12, 52), new Vec(236, 116)),
      },
    },
  ])("places the parts on $name", ({ width, height, maxPetals, want }) => {
    expect(hudLayout({ width, height }, maxPetals)).toEqual(want);
  });

  it.each([
    { name: "a phone in portrait", width: 320, height: 568 },
    { name: "a phone in landscape", width: 568, height: 320 },
    { name: "a tablet in portrait", width: 768, height: 1024 },
    { name: "a tablet in landscape", width: 1024, height: 768 },
  ])(
    "gives big enough buttons on the screen, with nothing overlapping, on $name",
    ({ width, height }) => {
      const { petals, paw, backpack, settings, tracker } = hudLayout(
        { width, height },
        5,
      );

      for (const button of [paw, backpack, settings]) {
        expect(button.max.x - button.min.x).toBeGreaterThanOrEqual(64);
        expect(button.max.y - button.min.y).toBeGreaterThanOrEqual(64);
      }

      const screen = new Rect(new Vec(0, 0), new Vec(width, height));
      const parts = Object.entries({
        petals,
        paw,
        backpack,
        settings,
        tracker,
      });
      const outside = parts.filter(
        ([, part]) => !screen.contains(part.min) || !screen.contains(part.max),
      );
      expect(outside).toEqual([]);

      const overlapping = parts.flatMap(([a, partA], i) =>
        parts
          .slice(i + 1)
          .filter(([, partB]) => overlap(partA, partB))
          .map(([b]) => `${a} and ${b}`),
      );
      expect(overlapping).toEqual([]);
    },
  );

  it.each([
    // The petals leave no room beside them, so the stars are under them.
    { width: 320, height: 568, left: 84, top: 52 },
    { width: 568, height: 320, left: 208, top: 12 },
    { width: 1024, height: 768, left: 436, top: 12 },
  ])(
    "centres a boss's stars at the top, clear of the rest, on $width by $height",
    ({ width, height, left, top }) => {
      const { bossStars, ...others } = hudLayout({ width, height }, 5, 5);

      const stars = new Rect(new Vec(left, top), new Vec(left + 152, top + 28));
      expect(bossStars).toEqual(stars);
      const covered = Object.entries(others).filter(([, part]) =>
        overlap(stars, part),
      );
      expect(covered).toEqual([]);
    },
  );
});

function overlap(a: Rect, b: Rect): boolean {
  return (
    a.min.x < b.max.x &&
    b.min.x < a.max.x &&
    a.min.y < b.max.y &&
    b.min.y < a.max.y
  );
}
