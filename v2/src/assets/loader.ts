import type { AssetManifest } from "../../tools/assets/assetList";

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
}

/**
 * Loads assets by logical path, such as maps/village.tmj. Each asset is
 * requested once: every later load of the path gives the same value, so
 * callers must not change what they get.
 */
export interface AssetLoader<TImage, TAudio> {
  loadJson(path: string): Promise<unknown>;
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
  const cache = new Map<string, Promise<unknown>>();

  const loadersByExtension: Record<string, (path: string) => Promise<unknown>> =
    {
      ".json": loadJson,
      ".tmj": loadJson,
      ".png": loadImage,
      ".ogg": loadAudio,
    };

  function loadJson(path: string) {
    return load(path, (response) => response.json() as Promise<unknown>);
  }

  function loadImage(path: string) {
    return load(path, async (response) => decodeImage(await response.blob()));
  }

  function loadAudio(path: string) {
    return load(path, async (response) =>
      decodeAudio(await response.arrayBuffer()),
    );
  }

  async function loadAll(
    paths: readonly string[],
    onProgress: ProgressCallback = () => {},
  ) {
    const totalBytes = paths.reduce(
      (sum, path) => sum + manifestEntry(path).bytes,
      0,
    );
    let settledBytes = 0;
    if (paths.length === 0) {
      onProgress(1);
    }
    return Promise.all(
      paths.map(async (path) => {
        const asset = await loadByExtension(path);
        settledBytes += manifestEntry(path).bytes;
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
    const asset = request(path).then(decode);
    cache.set(path, asset);
    return asset;
  }

  async function request(path: string): Promise<Response> {
    const url = baseUrl + manifestEntry(path).url;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`${path}: ${url} answered ${response.status}`);
    }
    return response;
  }

  function manifestEntry(path: string) {
    const entry = manifest[path];
    if (!entry) {
      throw new Error(`${path} is not in the asset manifest`);
    }
    return entry;
  }

  return { loadJson, loadImage, loadAudio, loadAll };
}
