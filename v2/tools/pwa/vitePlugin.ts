import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  build,
  type HtmlTagDescriptor,
  type Plugin,
  type Rolldown,
} from "vite";
import { contentHash, listFiles } from "../assets/assetList.ts";

const MANIFEST_FILE = "manifest.webmanifest";
const WORKER_FILE = "sw.js";
const WORKER_SOURCE = fileURLToPath(
  new URL("../../src/sw/sw.ts", import.meta.url),
);
const APPLE_TOUCH_ICON = "icons/apple-touch-icon.png";
const SHORT_NAME = "Critters 3D";
const THEME_COLOR = "#181425";

/**
 * What the browser needs to install v2 as an app of its own beside v1. Every
 * URL is relative, so that it holds under any base. The colours and the icons
 * are v1's.
 */
const MANIFEST = {
  id: "./",
  name: "Critter Kingdom 3D",
  short_name: SHORT_NAME,
  lang: "en",
  start_url: "./",
  scope: "./",
  display: "fullscreen",
  orientation: "landscape",
  theme_color: THEME_COLOR,
  background_color: "#3e8948",
  icons: [
    {
      src: "icons/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "icons/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "icons/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
};

const INSTALL_TAGS: HtmlTagDescriptor[] = [
  meta("theme-color", THEME_COLOR),
  meta("mobile-web-app-capable", "yes"),
  meta("apple-mobile-web-app-capable", "yes"),
  meta("apple-mobile-web-app-title", SHORT_NAME),
  link("manifest", MANIFEST_FILE),
  link("apple-touch-icon", APPLE_TOUCH_ICON),
];

/**
 * Makes a production build installable and playable offline: adds the web app
 * manifest, the icons from iconsDir, the tags in the page that point at them,
 * and the service worker that stores the build. The dev server has none of it.
 */
export function pwaPlugin(iconsDir: string): Plugin {
  return {
    name: "critterkingdom-pwa",
    apply: "build",

    transformIndexHtml() {
      return INSTALL_TAGS;
    },

    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: MANIFEST_FILE,
        source: JSON.stringify(MANIFEST, null, 2),
      });
      const icons = [...MANIFEST.icons.map(({ src }) => src), APPLE_TOUCH_ICON];
      for (const icon of icons) {
        this.emitFile({
          type: "asset",
          fileName: icon,
          source: readFileSync(join(iconsDir, icon.slice("icons/".length))),
        });
      }
    },

    // Not in generateBundle: only the written folder is sure to have every
    // file as it is served, whatever the other plugins do.
    async writeBundle({ dir }) {
      if (dir === undefined) {
        throw new Error("the service worker needs a build with an output dir");
      }
      writeFileSync(join(dir, WORKER_FILE), await buildWorker(dir));
    },
  };
}

/** The code of the service worker that stores the build in this folder. */
async function buildWorker(dir: string): Promise<string> {
  // One of an earlier build is there when Vite did not empty the folder.
  const files = listFiles(dir).filter((file) => file !== WORKER_FILE);
  // From the content too: the icons and the page keep their names.
  const version = contentHash(
    files
      .map((file) => `${file} ${contentHash(readFileSync(join(dir, file)))}`)
      .join("\n"),
  );
  const result = await build({
    configFile: false,
    logLevel: "warn",
    define: {
      __PRECACHE__: files.map((file) => (file === "index.html" ? "./" : file)),
      __BUILD_VERSION__: JSON.stringify(version),
    },
    build: {
      write: false,
      rolldownOptions: {
        input: WORKER_SOURCE,
        // A classic script, because not every browser runs a worker module.
        output: { format: "iife" },
      },
    },
  });
  // One output and no watching, so this is the only shape it can have.
  return (result as Rolldown.RolldownOutput).output[0].code;
}

function meta(name: string, content: string): HtmlTagDescriptor {
  return { tag: "meta", attrs: { name, content }, injectTo: "head" };
}

function link(rel: string, href: string): HtmlTagDescriptor {
  return { tag: "link", attrs: { rel, href }, injectTo: "head" };
}
