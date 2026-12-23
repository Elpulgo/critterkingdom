import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pwaPlugin } from "./vitePlugin.ts";

const v1Icons = fileURLToPath(new URL("../../../web/icons", import.meta.url));

const SCOPE = "https://critters.test/critterkingdom/v2/";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pwa-plugin-"));
  mkdirSync(join(root, "src"));
  writeFileSync(
    join(root, "index.html"),
    '<!doctype html><html><head><title>Game</title></head><body><script type="module" src="/src/main.js"></script></body></html>',
  );
  writeFileSync(join(root, "src", "main.js"), "console.log('play');");
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

// The base is where the site will have it: the links must not depend on it.
async function buildGame(iconsDir = v1Icons) {
  await build({
    root,
    base: "/critterkingdom/v2/",
    configFile: false,
    logLevel: "silent",
    plugins: [pwaPlugin(iconsDir)],
  });
}

describe("production build", () => {
  beforeEach(() => buildGame());

  it("can be installed as Critter Kingdom 3D, with v1's icons, wherever it is served", () => {
    const dist = join(root, "dist");
    const manifest = JSON.parse(
      readFileSync(join(dist, "manifest.webmanifest"), "utf8"),
    );

    expect(manifest).toMatchObject({
      id: "./",
      name: "Critter Kingdom 3D",
      short_name: "Critters 3D",
      start_url: "./",
      scope: "./",
    });
    expect(manifest.icons.map(({ src }: { src: string }) => src)).toEqual([
      "icons/icon-192.png",
      "icons/icon-512.png",
      "icons/icon-maskable-512.png",
    ]);
    const icons = readdirSync(join(dist, "icons")).sort();
    expect(icons).toEqual([
      "apple-touch-icon.png",
      "icon-192.png",
      "icon-512.png",
      "icon-maskable-512.png",
    ]);
    for (const icon of icons) {
      expect(readFileSync(join(dist, "icons", icon))).toEqual(
        readFileSync(join(v1Icons, icon)),
      );
    }
  });

  it("links the manifest from its page and suggests Critters 3D on an iPad", () => {
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    const tags = page.match(/<(meta|link)\b[^>]*>/g);

    expect(tags).toEqual(
      expect.arrayContaining([
        '<link rel="manifest" href="manifest.webmanifest">',
        '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
        '<meta name="theme-color" content="#181425">',
        '<meta name="mobile-web-app-capable" content="yes">',
        '<meta name="apple-mobile-web-app-capable" content="yes">',
        '<meta name="apple-mobile-web-app-title" content="Critters 3D">',
      ]),
    );
  });
});

describe("service worker of the build", () => {
  it("stores exactly the files of the build", async () => {
    await buildGame();
    const browser = startWorker();

    await browser.dispatch("install");

    expect([...browser.stored.keys()].sort()).toEqual([
      SCOPE,
      expect.stringMatching(/\/v2\/assets\/index-[^/]+\.js$/),
      `${SCOPE}icons/apple-touch-icon.png`,
      `${SCOPE}icons/icon-192.png`,
      `${SCOPE}icons/icon-512.png`,
      `${SCOPE}icons/icon-maskable-512.png`,
      `${SCOPE}manifest.webmanifest`,
    ]);
  });

  it("takes over the open page and starts the game without a network", async () => {
    await buildGame();
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    const browser = startWorker();
    await browser.dispatch("install");
    await browser.dispatch("activate");
    rmSync(join(root, "dist"), { recursive: true });

    const [response] = await browser.dispatch("fetch", {
      request: { method: "GET", mode: "navigate", url: `${SCOPE}?map=meadow` },
    });

    expect(browser.claimed).toBe(true);
    expect(await (response as Response).text()).toBe(page);
  });

  // Neither has a content hash in its name.
  it.each([
    ["an icon", "icons/icon-192.png"],
    ["the page", "index.html"],
  ])("has a new version only when a file changes: %s", async (_name, file) => {
    const iconsDir = join(root, "icons");
    cpSync(v1Icons, iconsDir, { recursive: true });
    const version = await versionOfBuild(iconsDir);

    expect(await versionOfBuild(iconsDir)).toBe(version);

    appendFileSync(join(root, file), "<!-- changed -->");
    expect(await versionOfBuild(iconsDir)).not.toBe(version);
  });
});

/** The name of the cache that the built worker stores the build in. */
async function versionOfBuild(iconsDir: string) {
  await buildGame(iconsDir);
  const browser = startWorker();
  await browser.dispatch("install");
  return browser.cacheName;
}

/**
 * Runs dist/sw.js as a classic script. Stands in for the browser: the worker's
 * globals, Cache Storage and the network, with dist/ as the site. There is no
 * skipWaiting, so a worker that calls it fails.
 */
function startWorker() {
  type Listener = (event: object) => void;
  const listeners = new Map<string, Listener>();
  const browser = {
    stored: new Map<string, Response>(),
    cacheName: "",
    claimed: false,
    /** Sends an event, and gives what the worker answered or waited for. */
    async dispatch(type: string, event: object = {}) {
      const work: unknown[] = [];
      const add = (promise: unknown) => work.push(promise);
      listeners.get(type)?.({ ...event, waitUntil: add, respondWith: add });
      return Promise.all(work);
    },
  };
  const scope = {
    URL,
    registration: { scope: SCOPE },
    clients: { claim: async () => void (browser.claimed = true) },
    addEventListener: (type: string, listener: Listener) =>
      void listeners.set(type, listener),
    caches: {
      async open(name: string) {
        browser.cacheName = name;
        return {
          match: async (url: string) => browser.stored.get(url)?.clone(),
          put: async (url: string, response: Response) =>
            void browser.stored.set(url, response),
        };
      },
      has: async () => true,
      keys: async () => [browser.cacheName],
      delete: async () => true,
    },
    async fetch(url: string) {
      const path = url.slice(SCOPE.length) || "index.html";
      const file = join(root, "dist", path);
      return existsSync(file)
        ? new Response(readFileSync(file))
        : new Response(null, { status: 404 });
    },
  };
  const code = readFileSync(join(root, "dist", "sw.js"), "utf8");
  runInNewContext(code, { ...scope, self: scope });
  return browser;
}
