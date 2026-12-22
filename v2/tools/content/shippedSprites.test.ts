import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildAtlas, type PixelImage } from "../../src/render/sprites/atlas.ts";
import { parseLayout } from "../../src/rules/anim/layout.ts";
import { listFiles } from "../assets/assetList.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

const partSheets = listFiles(assetsDir).filter((path) =>
  /^sprites\/.+\.json$/.test(path),
);

describe("the atlas of a shipped part sheet", () => {
  // 1024 by 512 is 2 MB on the GPU. A sheet over it needs smaller art.
  it.each(partSheets)("is at most 1024 by 512 pixels for %s", (path) => {
    const layout = parseLayout(
      JSON.parse(readFileSync(join(assetsDir, path), "utf8")),
    );
    // Blank images of the parts' sizes: only the packing matters here.
    const images = new Map<string, PixelImage>();
    for (const { parts } of layout.views.values()) {
      for (const { image, box } of parts) {
        const { x, y } = box.max.sub(box.min).scale(layout.pxPerWorldPixel);
        const pixels = new Uint8ClampedArray(x * y * 4);
        images.set(image, { pixels, width: x, height: y });
      }
    }

    const { width, height } = buildAtlas(layout, images);

    expect(width).toBeLessThanOrEqual(1024);
    expect(height).toBeLessThanOrEqual(512);
  });
});
