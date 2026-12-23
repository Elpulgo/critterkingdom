import { readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import type { Plugin } from "vite";
import {
  type AssetEntry,
  buildManifest,
  collectAssets,
  contentHash,
  isAllowlisted,
} from "./assetList.ts";

const DEV_MANIFEST_URL = "asset-manifest.json";

const CONTENT_TYPES: Record<string, string> = {
  ".json": "application/json",
  ".tmj": "application/json",
  ".png": "image/png",
  ".ogg": "audio/ogg",
  ".ttf": "font/ttf",
  ".glb": "model/gltf-binary",
};

/**
 * Gives the game the allowlisted files of assetsDir and a manifest of them,
 * whose URL the code reads from __ASSET_MANIFEST_URL__.
 *
 * The dev server answers from assetsDir on every request, so a reload shows an
 * edited asset. A build writes each file under a name with its content hash.
 */
export function assetsPlugin(assetsDir: string): Plugin {
  let assets: AssetEntry[] = [];
  let manifestJson = "";
  let manifestUrl = DEV_MANIFEST_URL;

  return {
    name: "critterkingdom-assets",

    config(_config, { command }) {
      if (command === "build") {
        assets = collectAssets(assetsDir);
        manifestJson = JSON.stringify(buildManifest(assets, { hashed: true }));
        manifestUrl = `asset-manifest-${contentHash(manifestJson)}.json`;
      }
      return {
        define: { __ASSET_MANIFEST_URL__: JSON.stringify(manifestUrl) },
      };
    },

    configureServer(server) {
      server.middlewares.use(serveAssets(assetsDir));
    },

    generateBundle() {
      const manifest = buildManifest(assets, { hashed: true });
      for (const { path } of assets) {
        this.emitFile({
          type: "asset",
          fileName: manifest[path].url,
          source: readFileSync(join(assetsDir, path)),
        });
      }
      this.emitFile({
        type: "asset",
        fileName: manifestUrl,
        source: manifestJson,
      });
    },
  };
}

/**
 * Answers requests for the manifest and for everything under /assets/. An
 * asset that is missing or not allowlisted is a 404 here, because Vite would
 * answer it with index.html.
 */
function serveAssets(assetsDir: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const urlPath = (req.url ?? "").split("?")[0];
    if (urlPath === `/${DEV_MANIFEST_URL}`) {
      const manifest = buildManifest(collectAssets(assetsDir), {
        hashed: false,
      });
      send(res, ".json", JSON.stringify(manifest));
    } else if (urlPath.startsWith("/assets/")) {
      const path = urlPath.slice("/assets/".length);
      const content = readAsset(assetsDir, path);
      if (content === undefined) {
        res.statusCode = 404;
        res.end(`${path} is not an asset v2 uses`);
      } else {
        send(res, extname(path), content);
      }
    } else {
      next();
    }
  };
}

function send(res: ServerResponse, ext: string, content: string | Buffer) {
  res.setHeader("Content-Type", CONTENT_TYPES[ext]);
  res.setHeader("Cache-Control", "no-cache");
  res.end(content);
}

/** Reads an allowlisted asset; undefined when there is none at this path. */
function readAsset(assetsDir: string, path: string): Buffer | undefined {
  // The allowlist alone would let data/../../secret.json out of the folder, so
  // only a path that is already in its plain form counts.
  const file = resolve(assetsDir, path);
  const plainPath = relative(assetsDir, file).split(sep).join("/");
  if (path !== plainPath || !isAllowlisted(path)) {
    return undefined;
  }
  const isFile = statSync(file, { throwIfNoEntry: false })?.isFile();
  return isFile ? readFileSync(file) : undefined;
}
