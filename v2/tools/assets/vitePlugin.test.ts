import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer, get, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { build, createServer, type ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AssetManifest } from "./assetList.ts";
import { assetsPlugin } from "./vitePlugin.ts";

let dir: string;
let root: string;
let assetsDir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "assets-plugin-"));
  root = join(dir, "game");
  assetsDir = join(dir, "assets");
  write("game/index.html", '<script type="module" src="/main.js"></script>');
  write("game/main.js", "console.log(__ASSET_MANIFEST_URL__);");
  write("assets/maps/a.tmj", "hello");
  write("assets/data/x/y.json", "hello!");
  write("assets/embed.go", "package assets");
  write("assets/notes.json", "{}");
  write("assets/fonts/OFL.txt", "licence");
});

afterEach(() => {
  rmSync(dir, { recursive: true });
});

function write(path: string, content: string) {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

describe("production build", () => {
  it("holds only the assets v2 uses, hashed and listed in the manifest", async () => {
    await build({
      root,
      configFile: false,
      logLevel: "silent",
      plugins: [assetsPlugin(assetsDir)],
    });

    const dist = join(root, "dist");
    const files = readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(dist, join(entry.parentPath, entry.name)).split(sep).join("/"),
      )
      .sort();
    // The hashes are how the SHA-256 of "hello!" and "hello" start.
    expect(files).toEqual([
      expect.stringMatching(/^asset-manifest-[0-9a-f]{8}\.json$/),
      "assets/data/x/y-ce06092f.json",
      expect.stringMatching(/^assets\/index-.+\.js$/),
      "assets/maps/a-2cf24dba.tmj",
      "index.html",
    ]);

    const [manifestFile, , script] = files;
    const manifest = JSON.parse(
      readFileSync(join(dist, manifestFile), "utf8"),
    ) as AssetManifest;
    expect(manifest).toEqual({
      "data/x/y.json": { url: "assets/data/x/y-ce06092f.json", bytes: 6 },
      "maps/a.tmj": { url: "assets/maps/a-2cf24dba.tmj", bytes: 5 },
    });
    for (const { url, bytes } of Object.values(manifest)) {
      expect(statSync(join(dist, url)).size).toBe(bytes);
    }
    expect(readFileSync(join(dist, script), "utf8")).toContain(manifestFile);
  });
});

describe("dev server", () => {
  let vite: ViteDevServer;
  let http: Server;

  beforeEach(async () => {
    vite = await createServer({
      root,
      configFile: false,
      logLevel: "silent",
      plugins: [assetsPlugin(assetsDir)],
      server: { middlewareMode: true, ws: false, watch: null },
    });
    http = createHttpServer(vite.middlewares);
    await new Promise<void>((done) => http.listen(0, "127.0.0.1", done));
  });

  afterEach(async () => {
    await new Promise((done) => http.close(done));
    await vite.close();
  });

  // Not fetch, which resolves ".." before it sends the request.
  function request(path: string) {
    const { port } = http.address() as AddressInfo;
    return new Promise<{ status?: number; body: string }>((done, fail) => {
      get({ host: "127.0.0.1", port, path, agent: false }, async (res) => {
        const chunks = await res.toArray();
        done({
          status: res.statusCode,
          body: Buffer.concat(chunks).toString(),
        });
      }).on("error", fail);
    });
  }

  it("serves an asset as it is on disk now", async () => {
    expect(await request("/assets/maps/a.tmj")).toEqual({
      status: 200,
      body: "hello",
    });

    write("assets/maps/a.tmj", "edited");

    expect((await request("/assets/maps/a.tmj")).body).toBe("edited");
    expect(JSON.parse((await request("/asset-manifest.json")).body)).toEqual({
      "data/x/y.json": { url: "assets/data/x/y.json", bytes: 6 },
      "maps/a.tmj": { url: "assets/maps/a.tmj", bytes: 6 },
    });
  });

  it("serves a font as a font", async () => {
    write("assets/fonts/F.ttf", "glyphs");
    const { port } = http.address() as AddressInfo;

    const response = await fetch(`http://127.0.0.1:${port}/assets/fonts/F.ttf`);

    expect(response.headers.get("Content-Type")).toBe("font/ttf");
    expect(await response.text()).toBe("glyphs");
  });

  it.each([
    ["a file v2 does not use", "/assets/notes.json"],
    ["a missing asset", "/assets/maps/b.tmj"],
    ["a path out of the assets folder", "/assets/data/../../secret.json"],
    ["an encoded one", "/assets/data/%2e%2e/%2e%2e/secret.json"],
  ])("answers 404 to %s", async (_case, path) => {
    write("secret.json", "secret");

    expect((await request(path)).status).toBe(404);
  });
});
