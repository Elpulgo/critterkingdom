import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkArtBudget } from "./artBudget.ts";

const shippedAssets = fileURLToPath(
  new URL("../../../assets", import.meta.url),
);

describe("the shipped art", () => {
  it("decodes within the memory budget", () => {
    expect(() => checkArtBudget(shippedAssets)).not.toThrow();
  });
});

describe("checkArtBudget", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "art-budget-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  // 300×2 and 5×3 pixels: 2400 + 60 bytes decoded.
  function writeTwoPictures() {
    mkdirSync(join(dir, "tiles"));
    writeFileSync(join(dir, "logo.png"), pngHeader("0000012c", "00000002"));
    writeFileSync(
      join(dir, "tiles", "grass.png"),
      pngHeader("00000005", "00000003"),
    );
    writeFileSync(join(dir, "critters.json"), "[]");
  }

  it("accepts art of exactly the budget", () => {
    writeTwoPictures();

    expect(checkArtBudget(dir, 2460)).toBe(2460);
  });

  it("reports how many bytes the art is over the budget", () => {
    writeTwoPictures();

    expect(() => checkArtBudget(dir, 2400)).toThrow(
      "the 2 PNGs decode to 2460 bytes, over the budget of 2400 bytes by 60 bytes",
    );
  });

  it.each([
    {
      name: "another type of file",
      content: Buffer.from("not really a picture, whatever its name says"),
    },
    {
      name: "a PNG cut off before its size",
      content: pngHeader("00000005", ""),
    },
  ])("names the .png file that is $name", ({ content }) => {
    writeTwoPictures();
    writeFileSync(join(dir, "tiles", "water.png"), content);

    expect(() => checkArtBudget(dir)).toThrow(
      new Error("tiles/water.png: not a PNG file"),
    );
  });

  it("treats a folder without PNGs as an error, not as art of no size", () => {
    writeFileSync(join(dir, "critters.json"), "[]");

    expect(() => checkArtBudget(dir)).toThrow("has no PNG files");
  });
});

/** The start of a PNG file, with its width and height as 8 hex digits each. */
function pngHeader(width: string, height: string): Buffer {
  return Buffer.from(
    `89504e470d0a1a0a0000000d49484452${width}${height}`,
    "hex",
  );
}
