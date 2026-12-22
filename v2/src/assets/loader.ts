import type { AssetManifest } from "../../tools/assets/assetList";
import { AssetError } from "./assetError";

/** Receives how much of a batch is loaded, from 0 to 1. */
export type ProgressCallback = (fraction: number) => void;

export interface AssetLoaderOptions<TImage, TAudio> {
  /** Every asset that can be loaded, by logical path. */
  manifest: AssetManifest;
  /** Goes in front of the manifest's URLs, so it ends with a slash. */
  baseUrl: string;
  fetch: (url: string) => Promise<Response>;
  decodeImage: (content: Blob) => Promise<TImage>;
  decodeAudio: (content: ArrayBuffer) => Promise<TAudio>;
  /**
   * True in development: a missing or broken asset rejects with an AssetError.
   * False in production: it is replaced by its fallback, with a warning.
   */
  strict: boolean;
  /** What replaces an image or sound that cannot be loaded. */
  fallbacks: { image: TImage; audio: TAudio };
  /** Told about each asset that was replaced; console.warn by default. */
  onWarning?: (error: AssetError) => void;
}

/**
 * Loads assets by logical path, such as maps/village.tmj. Each asset is
 * requested once: every later load of the path gives the same value, so
 * callers must not change what they get. Only a failed load is requested again
 * by the next call.
 */
export interface AssetLoader<TImage, TAudio> {
  /**
   * The fallback replaces the data in production when it cannot be loaded.
   * Without one the load rejects there too, as it does in a batch.
   */
  loadJson(path: string, fallback?: unknown): Promise<unknown>;
  loadImage(path: string): Promise<TImage>;
  loadAudio(path: string): Promise<TAudio>;
  /**
   * Loads a batch and resolves to its values, in the order of paths. Reports
   * progress after each asset, weighted by its size, and ends at exactly 1.
   */
  loadAll(
    paths: readonly string[],
    onProgress?: ProgressCallback,
  ): Promise<unknown[]>;
}

export function createAssetLoader<TImage, TAudio>(
  options: AssetLoaderOptions<TImage, TAudio>,
): AssetLoader<TImage, TAudio> {
  // The browser's fetch throws when it is called as a method of options.
  const { manifest, baseUrl, fetch, decodeImage, decodeAudio } = options;
  const { strict, fallbacks, onWarning = console.warn } = options;
  const cache = new Map<string, Promise<unknown>>();

  const loadersByExtension: Record<string, (path: string) => Promise<unknown>> =
    {
      ".json": loadJson,
      ".tmj": loadJson,
      ".png": loadImage,
      ".ogg": loadAudio,
    };

  function loadJson(path: string, fallback?: unknown) {
    const json = load(path, (response) => response.json() as Promise<unknown>);
    return orFallback(json, fallback);
  }

  function loadImage(path: string) {
    const image = load(path, async (response) =>
      decodeImage(await response.blob()),
    );
    return orFallback(image, fallbacks.image);
  }

  function loadAudio(path: string) {
    const audio = load(path, async (response) =>
      decodeAudio(await response.arrayBuffer()),
    );
    return orFallback(audio, fallbacks.audio);
  }

  async function loadAll(
    paths: readonly string[],
    onProgress: ProgressCallback = () => {},
  ) {
    const totalBytes = paths.reduce((sum, path) => sum + bytesOf(path), 0);
    let settledBytes = 0;
    if (paths.length === 0) {
      onProgress(1);
    }
    return Promise.all(
      paths.map(async (path) => {
        const asset = await loadByExtension(path);
        settledBytes += bytesOf(path);
        onProgress(totalBytes === 0 ? 1 : settledBytes / totalBytes);
        return asset;
      }),
    );
  }

  function loadByExtension(path: string) {
    const loader = loadersByExtension[path.slice(path.lastIndexOf("."))];
    if (!loader) {
      throw new Error(`${path} is not a kind of asset the loader knows`);
    }
    return loader(path);
  }

  /** Gives the cached asset, also while its first load is still running. */
  function load<T>(
    path: string,
    decode: (response: Response) => Promise<T>,
  ): Promise<T> {
    const cached = cache.get(path);
    if (cached) {
      return cached as Promise<T>;
    }
    const asset = request(path, decode);
    cache.set(path, asset);
    asset.catch(() => cache.delete(path));
    return asset;
  }

  /** Every way this can fail rejects with an AssetError. */
  async function request<T>(
    path: string,
    decode: (response: Response) => Promise<T>,
  ): Promise<T> {
    const entry = manifest[path];
    if (!entry) {
      throw new AssetError(path, undefined, "is not in the asset manifest");
    }
    const url = baseUrl + entry.url;
    let response: Response;
    try {
      response = await fetch(url);
    } catch (error) {
      throw new AssetError(path, url, "could not be requested", error);
    }
    if (!response.ok) {
      throw new AssetError(path, url, `answered HTTP ${response.status}`);
    }
    try {
      return await decode(response);
    } catch (error) {
      throw new AssetError(path, url, "could not be decoded", error);
    }
  }

  /** In production, replaces an asset that failed when there is a fallback. */
  async function orFallback<T>(
    asset: Promise<T>,
    fallback: T | undefined,
  ): Promise<T> {
    try {
      return await asset;
    } catch (error) {
      if (strict || fallback === undefined || !(error instanceof AssetError)) {
        throw error;
      }
      onWarning(error);
      return fallback;
    }
  }

  /** An asset missing from the manifest has no size to weigh. */
  function bytesOf(path: string): number {
    return manifest[path]?.bytes ?? 0;
  }

  return { loadJson, loadImage, loadAudio, loadAll };
}
