import type { AssetManifest } from "../../tools/assets/assetList";
import { createBrowserDecoders } from "../assets/browserDecoders";
import { createAssetLoader } from "../assets/loader";
import { type LoaderDemoSummary, runLoaderDemo } from "./loaderDemo";

const progressBar = document.querySelector("progress")!;
const result = document.querySelector("pre")!;

try {
  const loader = createAssetLoader({
    manifest: await fetchManifest(),
    baseUrl: import.meta.env.BASE_URL,
    fetch,
    ...createBrowserDecoders(new AudioContext()),
    strict: import.meta.env.DEV,
  });
  const summary = await runLoaderDemo(loader, (fraction) => {
    progressBar.value = fraction;
  });
  result.textContent = describe(summary);
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

async function fetchManifest(): Promise<AssetManifest> {
  const url = import.meta.env.BASE_URL + __ASSET_MANIFEST_URL__;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}`);
  }
  return (await response.json()) as AssetManifest;
}

function describe(summary: LoaderDemoSummary): string {
  return [
    `Village: ${summary.mapWidth} by ${summary.mapHeight} tiles`,
    `Items: ${summary.itemCount}`,
    `Frog: ${summary.frogTextures.join(", ")}`,
  ].join("\n");
}
