import { DataTexture, LinearFilter, SRGBColorSpace, type Texture } from "three";
import type { AssetLoader } from "../assets/loader";
import {
  type Atlas,
  buildAtlas,
  type CoatChoice,
  type PixelImage,
} from "../render/sprites/atlas";
import {
  type Character,
  parseCharacter,
  staticCharacter,
} from "../rules/anim/character";
import { type Layout, parseLayout } from "../rules/anim/layout";
import { Fields } from "../rules/content/fields";

/** Which character to load. */
export type CharacterSource =
  /** The id of an animated character, such as "fox" for data/rigs/fox.json. */
  | { readonly rig: string }
  /**
   * The folder under sprites/ of a character that has no rig, such as
   * "npcs/mayor_owl".
   */
  | { readonly sprite: string };

/** What createCharacterSprite needs to draw a character. */
export interface CharacterArt {
  readonly character: Character;
  readonly atlas: Atlas;
  /** Holds the atlas's pixels. A sprite made from it frees it. */
  readonly texture: Texture;
}

/**
 * Loads a character and paints its atlas, in the given coat or else in the
 * colours it is drawn in. Every call paints a new atlas with a texture of its
 * own, so give each sprite its own art. Rejects when the rig or the part sheet
 * cannot be loaded or is broken.
 */
export async function loadCharacterArt(
  loader: AssetLoader<Texture, unknown>,
  source: CharacterSource,
  coat?: CoatChoice,
): Promise<CharacterArt> {
  const { character, textures } =
    "rig" in source
      ? await loadRigged(loader, source.rig)
      : await loadStatic(loader, source.sprite);
  const images = new Map(
    Object.entries(textures).map(([name, texture]) => [
      name,
      readPixels(texture),
    ]),
  );
  const atlas = buildAtlas(character.layout, images, coat);
  return { character, atlas, texture: atlasTexture(atlas) };
}

interface LoadedCharacter {
  readonly character: Character;
  /** By the file name of the part image. */
  readonly textures: Readonly<Record<string, Texture>>;
}

async function loadRigged(
  loader: AssetLoader<Texture, unknown>,
  id: string,
): Promise<LoadedCharacter> {
  const rig = await loader.loadJson(`data/rigs/${id}.json`);
  const sprite = new Fields(rig, "character data").text("sprite");
  const { layout, textures } = await loadParts(loader, sprite);
  return { character: parseCharacter(layout, rig), textures };
}

async function loadStatic(
  loader: AssetLoader<Texture, unknown>,
  sprite: string,
): Promise<LoadedCharacter> {
  const { layout, textures } = await loadParts(loader, sprite);
  return { character: staticCharacter(sprite, layout), textures };
}

async function loadParts(
  loader: AssetLoader<Texture, unknown>,
  sprite: string,
): Promise<{ layout: Layout; textures: Record<string, Texture> }> {
  const { sheet, textures } = await loader.loadPartSheet(sprite);
  return { layout: parseLayout(sheet), textures };
}

/**
 * The pixels of an image from the asset loader, in the order its rows have
 * there: the bottom one first. Only a decoded image file needs a canvas; what
 * the loader shows for a missing one already is a texture of plain pixels.
 */
function readPixels(texture: Texture): PixelImage {
  if (texture instanceof DataTexture) {
    const { data, width, height } = texture.image;
    return { pixels: new Uint8ClampedArray(data!), width, height };
  }
  const image = texture.image as ImageBitmap;
  const { width, height } = image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // The pixels are only read, so they do not need to go to the GPU first.
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  return {
    pixels: context.getImageData(0, 0, width, height).data,
    width,
    height,
  };
}

/**
 * The first row of a DataTexture is the bottom one, as in the loader's images.
 * It has no mipmaps, which would take a third more memory: the camera shows the
 * drawings at about their own size.
 */
function atlasTexture({ pixels, width, height }: Atlas): Texture {
  const texture = new DataTexture(pixels, width, height);
  texture.colorSpace = SRGBColorSpace;
  // A DataTexture shows hard pixels unless told otherwise.
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
