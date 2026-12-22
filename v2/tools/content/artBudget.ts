import { readFileSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "../assets/assetList.ts";

/**
 * The most memory, in bytes, the art may take once every PNG is decoded to RGBA
 * (width × height × 4). The game must stay under about 300 MB on iOS, and
 * decoded art is the largest part of it that grows with content. v1 checks the
 * same files against the same number in internal/content/art_budget_test.go.
 */
export const DECODED_ART_BUDGET = 64_000_000;

/**
 * How every PNG starts: the 8-byte signature, then the length (13) and the type
 * of the IHDR chunk. The width and the height follow, 4 bytes each.
 */
const PNG_START = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const WIDTH_AT = 16;
const HEIGHT_AT = 20;
const SIZE_END = 24;

/**
 * Sums the decoded size of every PNG under assetsDir and returns it in bytes.
 * Throws when the sum is over the budget; a sum equal to it is within. Throws
 * too when a .png file is not a PNG, naming the file, and when there are no
 * PNGs at all: that is a wrong folder, not small art.
 */
export function checkArtBudget(
  assetsDir: string,
  budget = DECODED_ART_BUDGET,
): number {
  const pngs = listFiles(assetsDir).filter((path) => /\.png$/i.test(path));
  if (pngs.length === 0) {
    throw new Error(`assets folder ${assetsDir} has no PNG files`);
  }
  const total = pngs.reduce(
    (sum, path) => sum + decodedSize(assetsDir, path),
    0,
  );
  if (total > budget) {
    throw new Error(
      `the ${pngs.length} PNGs decode to ${total} bytes, over the budget of ${budget} bytes by ${total - budget} bytes; shrink or drop art`,
    );
  }
  return total;
}

/** The bytes one PNG takes decoded to RGBA, from the size in its header. */
function decodedSize(assetsDir: string, path: string): number {
  const content = readFileSync(join(assetsDir, path));
  if (
    content.length < SIZE_END ||
    !content.subarray(0, PNG_START.length).equals(PNG_START)
  ) {
    throw new Error(`${path}: not a PNG file`);
  }
  return content.readUInt32BE(WIDTH_AT) * content.readUInt32BE(HEIGHT_AT) * 4;
}
