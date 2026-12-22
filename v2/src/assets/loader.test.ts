import { beforeEach, describe, expect, it } from "vitest";
import { type AssetLoaderOptions, createAssetLoader } from "./loader";

const manifest = {
  "data/items.json": { url: "assets/data/items-11111111.json", bytes: 100 },
  "sprites/frog.png": { url: "assets/sprites/frog-22222222.png", bytes: 300 },
  "audio/pond.ogg": { url: "assets/audio/pond-33333333.ogg", bytes: 700 },
};

const contentByUrl: Record<string, string> = {
  "/game/assets/data/items-11111111.json": '{"coin":1}',
  "/game/assets/sprites/frog-22222222.png": "frog",
  "/game/assets/audio/pond-33333333.ogg": "pond",
};

describe("asset loader", () => {
  let requests: string[];

  beforeEach(() => {
    requests = [];
  });

  function newLoader(
    overrides: Partial<AssetLoaderOptions<string, string>> = {},
  ) {
    return createAssetLoader({
      manifest,
      baseUrl: "/game/",
      // Stands in for the network.
      fetch: async (url) => {
        requests.push(url);
        const content = contentByUrl[url];
        return new Response(content, { status: content ? 200 : 404 });
      },
      // Stand in for the browser's image and audio decoding.
      decodeImage: async (blob) => `image of ${await blob.text()}`,
      decodeAudio: async (data) => `sound of ${new TextDecoder().decode(data)}`,
      ...overrides,
    });
  }

  it("weighs the progress of a batch by the size of its assets", async () => {
    let finishImage = () => {};
    const imageMayFinish = new Promise<void>((resolve) => {
      finishImage = resolve;
    });
    const loader = newLoader({
      decodeImage: async () => {
        await imageMayFinish;
        return "frog image";
      },
    });
    const progress: number[] = [];

    const assets = await loader.loadAll(
      ["sprites/frog.png", "data/items.json"],
      (fraction) => {
        progress.push(fraction);
        finishImage();
      },
    );

    expect(progress).toEqual([0.25, 1]);
    expect(assets).toEqual(["frog image", { coin: 1 }]);
  });

  it("ends the progress of an empty batch at 1", async () => {
    const progress: number[] = [];

    await newLoader().loadAll([], (fraction) => progress.push(fraction));

    expect(progress).toEqual([1]);
  });

  it("requests an asset from the manifest's URL under the base URL", async () => {
    expect(await newLoader().loadImage("sprites/frog.png")).toBe(
      "image of frog",
    );
    expect(requests).toEqual(["/game/assets/sprites/frog-22222222.png"]);
  });

  it("requests an asset once, however often it is loaded", async () => {
    const loader = newLoader();
    const progress: number[] = [];

    await Promise.all([
      loader.loadAudio("audio/pond.ogg"),
      loader.loadAudio("audio/pond.ogg"),
    ]);
    const assets = await loader.loadAll(
      ["audio/pond.ogg", "data/items.json"],
      (fraction) => progress.push(fraction),
    );

    expect(assets).toEqual(["sound of pond", { coin: 1 }]);
    expect(requests).toEqual([
      "/game/assets/audio/pond-33333333.ogg",
      "/game/assets/data/items-11111111.json",
    ]);
    expect(progress).toEqual([0.875, 1]);
  });
});
