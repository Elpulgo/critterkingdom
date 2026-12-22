import { DataTexture, SRGBColorSpace, Texture } from "three";
import type { AssetLoaderOptions } from "./loader";

/** The part of the loader's options that only works in a browser. */
export type BrowserDecoders = Pick<
  AssetLoaderOptions<Texture, AudioBuffer>,
  "decodeImage" | "decodeAudio" | "fallbacks"
>;

/**
 * Decodes images to three.js textures and sounds to audio buffers. The context
 * may still be suspended, so sounds can load before the player's first tap.
 */
export function createBrowserDecoders(
  audioContext: AudioContext,
): BrowserDecoders {
  return {
    decodeImage,
    decodeAudio: (content) => audioContext.decodeAudioData(content),
    fallbacks: {
      image: transparentTexture(),
      audio: audioContext.createBuffer(1, 1, audioContext.sampleRate),
    },
  };
}

async function decodeImage(content: Blob): Promise<Texture> {
  // WebGL ignores a texture's own flipY and alpha settings for a bitmap, so
  // the bitmap itself is made the way three.js expects an image.
  const bitmap = await createImageBitmap(content, {
    imageOrientation: "flipY",
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const texture = new Texture(bitmap);
  texture.flipY = false;
  return readyToDraw(texture);
}

/** One see-through pixel, so a missing image shows as nothing. */
function transparentTexture(): Texture {
  return readyToDraw(new DataTexture(new Uint8Array(4), 1, 1));
}

function readyToDraw(texture: Texture): Texture {
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
