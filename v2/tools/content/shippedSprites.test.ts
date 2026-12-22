import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildAtlas, type PixelImage } from "../../src/render/sprites/atlas.ts";
import {
  createSpriteVertices,
  uprightStretch,
  writeSpriteVertices,
} from "../../src/render/sprites/spriteGeometry.ts";
import { type ActionName, Animator } from "../../src/rules/anim/animator.ts";
import { type Layout, parseLayout } from "../../src/rules/anim/layout.ts";
import { listFiles } from "../assets/assetList.ts";
import { readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

const partSheets = listFiles(assetsDir).filter((path) =>
  /^sprites\/.+\.json$/.test(path),
);

/**
 * Blank images of the parts' sizes, for tests of where images go and not of what
 * they show.
 */
function blankImages(layout: Layout): Map<string, PixelImage> {
  const images = new Map<string, PixelImage>();
  for (const { parts } of layout.views.values()) {
    for (const { image, box } of parts) {
      const { x, y } = box.max.sub(box.min).scale(layout.pxPerWorldPixel);
      const pixels = new Uint8ClampedArray(x * y * 4);
      images.set(image, { pixels, width: x, height: y });
    }
  }
  return images;
}

describe("the atlas of a shipped part sheet", () => {
  // 1024 by 512 is 2 MB on the GPU. A sheet over it needs smaller art.
  it.each(partSheets)("is at most 1024 by 512 pixels for %s", (path) => {
    const layout = parseLayout(
      JSON.parse(readFileSync(join(assetsDir, path), "utf8")),
    );

    const { width, height } = buildAtlas(layout, blankImages(layout));

    expect(width).toBeLessThanOrEqual(1024);
    expect(height).toBeLessThanOrEqual(512);
  });
});

describe("a shipped rig", () => {
  const rigs = [...readContent(assetsDir).rigs].map(([id, { value }]) => ({
    id,
    character: value,
  }));
  const plays: {
    animation: string;
    walking: boolean;
    action?: ActionName;
  }[] = [
    { animation: "idle", walking: false },
    { animation: "walk", walking: true },
    { animation: "swing", walking: false, action: "swing" },
    { animation: "hurt", walking: false, action: "hurt" },
    { animation: "nap", walking: false, action: "nap" },
  ];

  it.each(rigs)(
    "gives $id's quads a place in every animation and view",
    ({ character }) => {
      const { layout } = character;
      const atlas = buildAtlas(layout, blankImages(layout));
      for (const view of ["down", "up", "side"]) {
        const quads = layout.view(view).parts.length + 1;
        for (const { animation, walking, action } of plays) {
          const animator = new Animator(character);
          const vertices = createSpriteVertices(quads);
          // Five seconds, longer than the period of any blink.
          for (let step = 1; step <= 50; step++) {
            animator.update(0.1, walking);
            animator.setAction(action, step * 0.1);
            // A number that is not written stays NaN.
            const { positions, uvs, flash } = vertices;
            [positions, uvs, flash].forEach((values) => values.fill(NaN));

            const written = writeSpriteVertices(
              vertices,
              animator.pose(view),
              atlas,
              {
                mirrored: view === "side",
                face: "default",
                lift: 0,
                stretch: uprightStretch(Math.PI / 4),
                shadowWidth: 10,
              },
            );

            const used = [
              ...positions.subarray(0, written * 4 * 3),
              ...uvs.subarray(0, written * 4 * 2),
              ...flash.subarray(0, written * 4),
            ];
            expect(written).toBeGreaterThan(1);
            expect(
              used.every(Number.isFinite),
              `${animation} in the ${view} view`,
            ).toBe(true);
          }
        }
      }
    },
  );
});
