import {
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
import { build } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pwaPlugin } from "./vitePlugin.ts";

const v1Icons = fileURLToPath(new URL("../../../web/icons", import.meta.url));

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

describe("production build", () => {
  // The base is where the site will have it: the links must not depend on it.
  beforeEach(async () => {
    await build({
      root,
      base: "/critterkingdom/v2/",
      configFile: false,
      logLevel: "silent",
      plugins: [pwaPlugin(v1Icons)],
    });
  });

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
