import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { HtmlTagDescriptor, Plugin } from "vite";

const MANIFEST_FILE = "manifest.webmanifest";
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
 * Makes a production build installable: adds the web app manifest, the icons
 * from iconsDir and the tags in the page that point at them. The dev server
 * has none of it.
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
  };
}

function meta(name: string, content: string): HtmlTagDescriptor {
  return { tag: "meta", attrs: { name, content }, injectTo: "head" };
}

function link(rel: string, href: string): HtmlTagDescriptor {
  return { tag: "link", attrs: { rel, href }, injectTo: "head" };
}
