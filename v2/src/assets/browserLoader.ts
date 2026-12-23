import type { Texture } from "three";
import type { AssetManifest } from "../../tools/assets/assetList";
import { createBrowserDecoders } from "./browserDecoders";
import { type AssetLoader, createAssetLoader } from "./loader";

/** Fetches the manifest and sets up a loader for the page that calls this. */
export async function createBrowserLoader(): Promise<
  AssetLoader<Texture, AudioBuffer>
> {
  return createAssetLoader({
    manifest: await fetchManifest(),
    baseUrl: import.meta.env.BASE_URL,
    fetch,
    ...createBrowserDecoders(new AudioContext()),
    strict: import.meta.env.DEV,
  });
}

/** Fetches the list of every asset that can be loaded. */
export async function fetchManifest(): Promise<AssetManifest> {
  const url = import.meta.env.BASE_URL + __ASSET_MANIFEST_URL__;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}`);
  }
  return (await response.json()) as AssetManifest;
}
