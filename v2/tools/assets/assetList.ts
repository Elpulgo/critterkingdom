import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";

/**
 * The files of ../assets that v2 uses, as patterns over logical paths. A file
 * that matches none of them is neither served nor built, so add a line here
 * when the game starts using a new folder or file type.
 */
export const ASSET_ALLOWLIST: readonly RegExp[] = [
  /^critters\.json$/,
  /^data\/.+\.json$/,
  /^maps\/[^/]+\.tmj$/,
  // Not the drawings of the characters, which only v1 uses: v2 has 3D models.
  /^sprites\/(?!(critters|npcs|enemies)\/).+\.(png|json)$/,
  /^tiles\/[^/]+\.png$/,
  /^audio\/.+\.ogg$/,
  /^fonts\/[^/]+\.ttf$/,
];

/** One allowlisted file of the assets folder. */
export interface AssetEntry {
  /** The logical path: relative to the assets folder, with forward slashes. */
  path: string;
  /** The size in bytes. */
  bytes: number;
  /** The contentHash of the file. */
  hash: string;
}

/** Where to fetch each asset, by logical path, and how large it is. */
export type AssetManifest = Record<string, { url: string; bytes: number }>;

/**
 * Lists every allowlisted file under assetsDir, in path order. Throws when the
 * folder is missing.
 */
export function collectAssets(assetsDir: string): AssetEntry[] {
  return listFiles(assetsDir)
    .filter(isAllowlisted)
    .map((path) => describeAsset(assetsDir, path));
}

/**
 * The logical path of every file under assetsDir, allowlisted or not, in path
 * order. Throws when the folder is missing.
 */
export function listFiles(assetsDir: string): string[] {
  return readdirSync(assetsDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(assetsDir, join(entry.parentPath, entry.name))
        .split(sep)
        .join("/"),
    )
    .sort((a, b) => (a < b ? -1 : 1));
}

/** Tells whether v2 uses the asset with this logical path. */
export function isAllowlisted(path: string): boolean {
  return ASSET_ALLOWLIST.some((pattern) => pattern.test(path));
}

function describeAsset(assetsDir: string, path: string): AssetEntry {
  const content = readFileSync(join(assetsDir, path));
  return {
    path,
    bytes: content.length,
    hash: contentHash(content),
  };
}

/** The first 8 hex characters of the SHA-256 of the content. */
export function contentHash(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 8);
}

/**
 * Builds the manifest for these assets, with URLs relative to the base URL.
 * Hashed URLs carry the content hash in the file name, so that a browser can
 * cache them forever; the others name the files as they are in the folder.
 */
export function buildManifest(
  entries: readonly AssetEntry[],
  { hashed }: { hashed: boolean },
): AssetManifest {
  return Object.fromEntries(
    entries.map((entry) => [
      entry.path,
      {
        url: `assets/${hashed ? hashedPath(entry) : entry.path}`,
        bytes: entry.bytes,
      },
    ]),
  );
}

/** Turns maps/village.tmj into maps/village-1a2b3c4d.tmj. */
function hashedPath({ path, hash }: AssetEntry): string {
  const { dir, name, ext } = posix.parse(path);
  return posix.join(dir, `${name}-${hash}${ext}`);
}
