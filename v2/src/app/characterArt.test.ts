import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DataTexture, type Texture } from "three";
import { describe, expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { type AssetLoader, createAssetLoader } from "../assets/loader";
import { loadCharacterArt } from "./characterArt";

const repoFolder = fileURLToPath(new URL("../../..", import.meta.url));
const assetsFolder = join(repoFolder, "assets");

/** Loads the game's own assets, except for a file that is missing. */
function newLoader(missingFile?: string): AssetLoader<Texture, ArrayBuffer> {
  return createAssetLoader<Texture, ArrayBuffer>({
    manifest: buildManifest(collectAssets(assetsFolder), { hashed: false }),
    baseUrl: repoFolder,
    // Stands in for the network: the unhashed URLs are paths in the repository.
    fetch: async (file) =>
      missingFile !== undefined && file.endsWith(missingFile)
        ? new Response(null, { status: 404 })
        : new Response(await readFile(file)),
    // Stand in for the browser's image and audio decoding.
    decodeImage: blankImage,
    decodeAudio: async (content) => content,
    fallbacks: { image: new DataTexture(), audio: new ArrayBuffer() },
    strict: true,
  });
}

/**
 * A see-through image of the PNG's size, which its header gives. Its pixels are
 * plain bytes, so reading them needs no canvas.
 */
async function blankImage(png: Blob): Promise<Texture> {
  const header = new DataView(await png.arrayBuffer());
  const width = header.getUint32(16);
  const height = header.getUint32(20);
  return new DataTexture(new Uint8Array(width * height * 4), width, height);
}

describe("loading the art of a character with a rig", () => {
  it("gives the fox its own motions and an atlas with all its part images", async () => {
    const { character, atlas } = await loadCharacterArt(newLoader(), {
      rig: "fox",
    });

    const kindsOf = (motions: typeof character.idle) =>
      motions.map(({ kind }) => kind);
    expect(character.sprite).toBe("critters/fox");
    expect(kindsOf(character.idle)).toEqual(["breathe", "blink"]);
    expect(kindsOf(character.walk)).toEqual([
      "bob",
      "patter",
      "patter",
      "wiggle",
      "wiggle",
    ]);
    const partImages = readdirSync(
      join(assetsFolder, "sprites/critters/fox"),
    ).filter((file) => file.endsWith(".png"));
    expect([...atlas.rects.keys()].sort()).toEqual(partImages.sort());
    const { min, max } = atlas.rects.get("down_body.png")!;
    expect(max.sub(min)).toEqual({ x: 96, y: 84 });
  });

  it("fails with the name of the part sheet when that is missing", async () => {
    const sheet = "sprites/critters/fox/fox.json";

    await expect(
      loadCharacterArt(newLoader(sheet), { rig: "fox" }),
    ).rejects.toThrow(sheet);
  });
});
