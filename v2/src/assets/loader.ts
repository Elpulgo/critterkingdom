import type { AssetManifest } from "../../tools/assets/assetList";
import { type MapJson, mapNeeds } from "../rules/mapNeeds";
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
  /**
   * Told about each asset that was replaced and, in development too, about
   * each map that could not be preloaded; console.warn by default.
   */
  onWarning?: (error: AssetError) => void;
}

/** A character drawn in parts, as the part sheet JSON describes it. */
export interface PartSheet {
  /** How many pixels of the images make one world pixel. */
  pxPerWorldPixel: number;
  /** The parts to draw per facing (down, up or side), back to front. */
  views: Record<string, { parts: SheetPart[] }>;
}

/**
 * One part in one view. Positions are in world pixels from the character's
 * feet, with y growing downwards.
 */
export interface SheetPart {
  name: string;
  /** The file name of the image, in the sheet's own folder. */
  image: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The point the part turns and squashes about. */
  pivotX: number;
  pivotY: number;
}

/** A part sheet with its images, by the file name the parts give them. */
export interface LoadedPartSheet<TImage> {
  sheet: PartSheet;
  textures: Record<string, TImage>;
}

/** A map that is ready to enter, while the maps next to it still load. */
export interface LoadedMap {
  map: MapJson;
  /**
   * Resolves when each map that a warp leads to has loaded or failed to. It
   * never rejects: a map that failed is loaded again when it is entered.
   */
  preloaded: Promise<void>;
}

/**
 * Loads assets by logical path, such as maps/village.tmj. Each asset is
 * requested once: every later load of the path gives the same value, so
 * callers must not change what they get. Only a failed load is requested again
 * by the next call.
 */
export interface AssetLoader<TImage, TAudio> {
  /**
   * Where the browser can fetch an asset itself, for CSS and fonts. Requests
   * nothing. Throws an AssetError, in production too, when the manifest does
   * not list the path.
   */
  url(path: string): string;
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
  /**
   * Loads a character's part sheet and every image it names. The character is
   * a folder under sprites/, such as critters/frog. Progress starts once the
   * sheet is there, because only the sheet tells which images follow. Rejects
   * in production too when the sheet itself cannot be loaded.
   */
  loadPartSheet(
    character: string,
    onProgress?: ProgressCallback,
  ): Promise<LoadedPartSheet<TImage>>;
  /**
   * Loads maps/<name>.tmj with the music and villagers it names, then starts
   * preloading the maps one warp away. Get the music and the villagers with
   * loadAudio and loadPartSheet, which request nothing again. Progress covers
   * this map only, and starts once its file and part sheets are there. Rejects
   * in production too when one of those cannot be loaded.
   */
  loadMap(name: string, onProgress?: ProgressCallback): Promise<LoadedMap>;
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

  function url(path: string): string {
    const entry = manifest[path];
    if (!entry) {
      throw new AssetError(path, undefined, "is not in the asset manifest");
    }
    return baseUrl + entry.url;
  }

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

  async function loadPartSheet(
    character: string,
    onProgress?: ProgressCallback,
  ) {
    const { sheet, images, paths } = await openPartSheet(character);
    // The sheet comes from the cache here; it is listed to count as progress.
    const [, ...textures] = await loadAll(paths, onProgress);
    return {
      sheet,
      textures: Object.fromEntries(
        images.map((image, i) => [image, textures[i] as TImage]),
      ),
    };
  }

  /** Loads only the sheet itself; paths lists it first, then its images. */
  async function openPartSheet(character: string) {
    const folder = `sprites/${character}`;
    const id = character.slice(character.lastIndexOf("/") + 1);
    const sheetPath = `${folder}/${id}.json`;
    const sheet = (await loadJson(sheetPath)) as PartSheet;
    const images = imagesOf(sheet);
    const paths = [sheetPath, ...images.map((image) => `${folder}/${image}`)];
    return { sheet, images, paths };
  }

  async function loadMap(name: string, onProgress?: ProgressCallback) {
    const { map, neighbours } = await loadMapAssets(name, onProgress);
    const preloaded = Promise.all(neighbours.map(preloadMap)).then(() => {});
    return { map, preloaded };
  }

  /** Loads a map and what it needs, but none of its neighbours. */
  async function loadMapAssets(name: string, onProgress?: ProgressCallback) {
    const path = mapPath(name);
    const map = (await loadJson(path)) as MapJson;
    const { assets, neighbours } = mapNeeds(map);
    const sheets = await Promise.all(assets.npcSheets.map(openPartSheet));
    await loadAll(
      [
        path,
        ...(assets.music ? [assets.music] : []),
        ...sheets.flatMap((sheet) => sheet.paths),
      ],
      onProgress,
    );
    return { map, neighbours };
  }

  /** Warns instead of rejecting, because nobody has entered the map yet. */
  async function preloadMap(name: string) {
    try {
      await loadMapAssets(name);
    } catch (error) {
      onWarning(
        error instanceof AssetError
          ? error
          : new AssetError(
              mapPath(name),
              undefined,
              "could not be preloaded",
              error,
            ),
      );
    }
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
    const assetUrl = url(path);
    let response: Response;
    try {
      response = await fetch(assetUrl);
    } catch (error) {
      throw new AssetError(path, assetUrl, "could not be requested", error);
    }
    if (!response.ok) {
      throw new AssetError(path, assetUrl, `answered HTTP ${response.status}`);
    }
    try {
      return await decode(response);
    } catch (error) {
      throw new AssetError(path, assetUrl, "could not be decoded", error);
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

  return {
    url,
    loadJson,
    loadImage,
    loadAudio,
    loadAll,
    loadPartSheet,
    loadMap,
  };
}

function mapPath(name: string): string {
  return `maps/${name}.tmj`;
}

/** The file names of the sheet's images, each once: views can share one. */
function imagesOf(sheet: PartSheet): string[] {
  const parts = Object.values(sheet.views).flatMap((view) => view.parts);
  return [...new Set(parts.map((part) => part.image))];
}
