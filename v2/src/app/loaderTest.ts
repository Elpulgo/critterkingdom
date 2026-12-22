import { createBrowserLoader } from "../assets/browserLoader";
import { type LoaderDemoSummary, runLoaderDemo } from "./loaderDemo";

const progressBar = document.querySelector("progress")!;
const result = document.querySelector("pre")!;

try {
  const loader = await createBrowserLoader();
  const summary = await runLoaderDemo(loader, (fraction) => {
    progressBar.value = fraction;
  });
  result.textContent = describe(summary);
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

function describe(summary: LoaderDemoSummary): string {
  return [
    `Village: ${summary.mapWidth} by ${summary.mapHeight} tiles`,
    `Items: ${summary.itemCount}`,
    `Frog: ${summary.frogTextures.join(", ")}`,
  ].join("\n");
}
