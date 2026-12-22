import { beforeEach, describe, expect, it } from "vitest";
import { AssetError } from "./assetError";
import { type AssetLoaderOptions, createAssetLoader } from "./loader";

const manifest = {
  "data/items.json": { url: "assets/data/items-11111111.json", bytes: 100 },
  "sprites/frog.png": { url: "assets/sprites/frog-22222222.png", bytes: 300 },
  "audio/pond.ogg": { url: "assets/audio/pond-33333333.ogg", bytes: 700 },
  "sprites/gone.png": { url: "assets/sprites/gone-44444444.png", bytes: 300 },
  "data/broken.json": { url: "assets/data/broken-55555555.json", bytes: 100 },
  "sprites/critters/newt/newt.json": { url: "assets/newt.json", bytes: 100 },
  "sprites/critters/newt/down_body.png": { url: "assets/db.png", bytes: 300 },
  "sprites/critters/newt/side_body.png": { url: "assets/sb.png", bytes: 300 },
  "sprites/critters/newt/eyes.png": { url: "assets/eyes.png", bytes: 300 },
  "maps/town.tmj": { url: "assets/town.tmj", bytes: 100 },
  "audio/music/town.ogg": { url: "assets/town.ogg", bytes: 100 },
  "sprites/npcs/owl/owl.json": { url: "assets/owl.json", bytes: 100 },
  "sprites/npcs/owl/body.png": { url: "assets/owl.png", bytes: 100 },
  "maps/lane.tmj": { url: "assets/lane.tmj", bytes: 100 },
  "audio/music/lane.ogg": { url: "assets/lane.ogg", bytes: 100 },
  "sprites/npcs/mole/mole.json": { url: "assets/mole.json", bytes: 100 },
  "sprites/npcs/mole/body.png": { url: "assets/mole.png", bytes: 100 },
  "maps/far.tmj": { url: "assets/far.tmj", bytes: 100 },
  "maps/crossing.tmj": { url: "assets/crossing.tmj", bytes: 100 },
};

/** A map file with music, a villager and warps, for those that are given. */
function mapFile(needs: { music?: string; npc?: string; warps?: string[] }) {
  const property = (name: string, value?: string) => ({
    properties: value ? [{ name, type: "string", value }] : [],
  });
  return JSON.stringify({
    ...property("music", needs.music),
    layers: [
      {
        name: "objects",
        objects: [
          ...(needs.npc ? [{ type: "npc", ...property("id", needs.npc) }] : []),
          ...(needs.warps ?? []).map((target) => ({
            type: "warp",
            ...property("target_map", target),
          })),
        ],
      },
    ],
  });
}

const contentByUrl: Record<string, string> = {
  "/game/assets/data/items-11111111.json": '{"coin":1}',
  "/game/assets/sprites/frog-22222222.png": "frog",
  "/game/assets/audio/pond-33333333.ogg": "pond",
  "/game/assets/data/broken-55555555.json": '{"coin":',
  "/game/assets/newt.json": `{"views":{
    "down":{"parts":[{"image":"down_body.png"},{"image":"eyes.png"}]},
    "side":{"parts":[{"image":"side_body.png"},{"image":"eyes.png"}]}
  }}`,
  "/game/assets/db.png": "front",
  "/game/assets/sb.png": "side",
  "/game/assets/eyes.png": "eyes",
  // town <-> lane -> far
  "/game/assets/town.tmj": mapFile({
    music: "town",
    npc: "owl",
    warps: ["lane"],
  }),
  "/game/assets/town.ogg": "town music",
  "/game/assets/owl.json":
    '{"views":{"down":{"parts":[{"image":"body.png"}]}}}',
  "/game/assets/owl.png": "owl",
  "/game/assets/lane.tmj": mapFile({
    music: "lane",
    npc: "mole",
    warps: ["town", "far"],
  }),
  "/game/assets/lane.ogg": "lane music",
  "/game/assets/mole.json":
    '{"views":{"down":{"parts":[{"image":"body.png"}]}}}',
  "/game/assets/mole.png": "mole",
  "/game/assets/far.tmj": mapFile({}),
  // The manifest does not list the map "nowhere".
  "/game/assets/crossing.tmj": mapFile({ warps: ["nowhere", "far"] }),
};

describe("asset loader", () => {
  let requests: string[];
  let warnings: AssetError[];

  beforeEach(() => {
    requests = [];
    warnings = [];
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
      strict: true,
      fallbacks: { image: "no image", audio: "silence" },
      onWarning: (error) => warnings.push(error),
      ...overrides,
    });
  }

  it("tells the URL of an asset without requesting it", () => {
    expect(newLoader().url("sprites/frog.png")).toBe(
      "/game/assets/sprites/frog-22222222.png",
    );
    expect(requests).toEqual([]);
  });

  it("has no URL for an asset the manifest does not list, in production too", () => {
    const loader = newLoader({ strict: false });

    expect(() => loader.url("fonts/Unknown.ttf")).toThrow(
      new AssetError(
        "fonts/Unknown.ttf",
        undefined,
        "is not in the asset manifest",
      ),
    );
  });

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

  it.each<{
    failure: string;
    path: string;
    overrides?: Partial<AssetLoaderOptions<string, string>>;
    message: string;
  }>([
    {
      failure: "an asset the manifest does not list",
      path: "sprites/unknown.png",
      message: "sprites/unknown.png is not in the asset manifest",
    },
    {
      failure: "an asset the server does not have",
      path: "sprites/gone.png",
      message:
        "sprites/gone.png (/game/assets/sprites/gone-44444444.png) answered HTTP 404",
    },
    {
      failure: "a request that fails",
      path: "sprites/frog.png",
      overrides: { fetch: () => Promise.reject(new Error("network is down")) },
      message:
        "sprites/frog.png (/game/assets/sprites/frog-22222222.png) could not be requested: network is down",
    },
    {
      failure: "content that cannot be decoded",
      path: "sprites/frog.png",
      overrides: { decodeImage: () => Promise.reject(new Error("not a PNG")) },
      message:
        "sprites/frog.png (/game/assets/sprites/frog-22222222.png) could not be decoded: not a PNG",
    },
  ])(
    "names the asset and the cause in development for $failure",
    async ({ path, overrides, message }) => {
      const error: unknown = await newLoader(overrides)
        .loadImage(path)
        .catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(AssetError);
      expect(error).toHaveProperty("message", message);
      expect(warnings).toEqual([]);
    },
  );

  it.each([
    { path: "sprites/gone.png", fallback: "no image" },
    { path: "sprites/unknown.png", fallback: "no image" },
    { path: "audio/pond.ogg", fallback: "silence" },
  ])(
    "replaces $path with its fallback in production when it fails",
    async ({ path, fallback }) => {
      const loader = newLoader({
        strict: false,
        decodeAudio: () => Promise.reject(new Error("not an Ogg file")),
      });
      const progress: number[] = [];

      const assets = await loader.loadAll([path, "data/items.json"], (done) =>
        progress.push(done),
      );

      expect(assets).toEqual([fallback, { coin: 1 }]);
      expect(warnings.map((warning) => warning.path)).toEqual([path]);
      expect(progress.at(-1)).toBe(1);
    },
  );

  it("replaces broken JSON in production only when the caller says with what", async () => {
    const loader = newLoader({ strict: false });

    expect(await loader.loadJson("data/broken.json", { coin: 0 })).toEqual({
      coin: 0,
    });
    await expect(loader.loadJson("data/broken.json")).rejects.toThrow(
      AssetError,
    );
    expect(warnings).toHaveLength(1);
  });

  it("requests an asset again after a failed load", async () => {
    let online = false;
    const loader = newLoader({
      fetch: async () => {
        if (!online) {
          throw new Error("network is down");
        }
        return new Response("frog");
      },
    });
    await expect(loader.loadImage("sprites/frog.png")).rejects.toThrow(
      "network is down",
    );
    online = true;

    expect(await loader.loadImage("sprites/frog.png")).toBe("image of frog");
  });

  it("loads a part sheet with each image its views name, once", async () => {
    const progress: number[] = [];

    const { sheet, textures } = await newLoader().loadPartSheet(
      "critters/newt",
      (fraction) => progress.push(fraction),
    );

    expect(Object.keys(sheet.views)).toEqual(["down", "side"]);
    expect(textures).toEqual({
      "down_body.png": "image of front",
      "side_body.png": "image of side",
      "eyes.png": "image of eyes",
    });
    expect([...requests].sort()).toEqual([
      "/game/assets/db.png",
      "/game/assets/eyes.png",
      "/game/assets/newt.json",
      "/game/assets/sb.png",
    ]);
    expect(progress).toEqual([0.1, 0.4, 0.7, 1]);
  });

  it("loads what a map needs first, then preloads the maps one warp away", async () => {
    const progress: number[] = [];
    let requestsWhenLoaded: string[] = [];

    const { preloaded } = await newLoader().loadMap("town", (fraction) => {
      progress.push(fraction);
      requestsWhenLoaded = [...requests];
    });

    expect(progress).toEqual([0.25, 0.5, 0.75, 1]);
    expect(requestsWhenLoaded.sort()).toEqual([
      "/game/assets/owl.json",
      "/game/assets/owl.png",
      "/game/assets/town.ogg",
      "/game/assets/town.tmj",
    ]);
    await preloaded;
    expect(requests.slice(4).sort()).toEqual([
      "/game/assets/lane.ogg",
      "/game/assets/lane.tmj",
      "/game/assets/mole.json",
      "/game/assets/mole.png",
    ]);
  });

  it("requests nothing when the player enters a preloaded map", async () => {
    const loader = newLoader();
    await (
      await loader.loadMap("lane")
    ).preloaded;
    requests = [];

    await (
      await loader.loadMap("town")
    ).preloaded;

    expect(requests).toEqual([]);
  });

  it("only warns about a neighbouring map that is missing, in development too", async () => {
    const loader = newLoader({ strict: true });

    const { preloaded } = await loader.loadMap("crossing");
    await preloaded;

    expect(warnings.map((warning) => warning.message)).toEqual([
      "maps/nowhere.tmj is not in the asset manifest",
    ]);
    expect(requests).toContain("/game/assets/far.tmj");
  });
});
