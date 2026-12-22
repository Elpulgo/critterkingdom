import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { constants, gzipSync } from "node:zlib";

/**
 * The most the JavaScript bundle may weigh over the wire, in bytes of gzip at
 * the best compression summed over every .js file.
 */
export const BUDGET_BYTES = 250_000;

/** One .js file of a bundle, with its sizes in bytes. */
export interface BundleFile {
  /** The path relative to the bundle folder, with slashes. */
  path: string;
  raw: number;
  gzip: number;
}

/** The measured .js files of a bundle, in path order, and their summed sizes. */
export interface BundleSize {
  files: BundleFile[];
  raw: number;
  gzip: number;
}

/**
 * Measures every .js file under dir, walking into subfolders. Throws when the
 * folder is missing or holds no .js files: that is a broken build, not a small
 * one.
 */
export function measureBundle(dir: string): BundleSize {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
    .map((entry) => measureFile(dir, join(entry.parentPath, entry.name)))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  if (files.length === 0) {
    throw new Error(`bundle folder ${dir} has no .js files`);
  }
  return {
    files,
    raw: files.reduce((sum, file) => sum + file.raw, 0),
    gzip: files.reduce((sum, file) => sum + file.gzip, 0),
  };
}

function measureFile(dir: string, file: string): BundleFile {
  const content = readFileSync(file);
  return {
    path: relative(dir, file).split(sep).join("/"),
    raw: content.length,
    gzip: gzipSync(content, { level: constants.Z_BEST_COMPRESSION }).length,
  };
}

/**
 * Throws when a gzipped total is over the limit. A total equal to the limit is
 * within budget.
 */
export function checkBudget(gzipTotal: number, limit = BUDGET_BYTES): void {
  if (gzipTotal > limit) {
    throw new Error(
      `bundle is ${gzipTotal} bytes gzipped, over the budget of ${limit} bytes by ${gzipTotal - limit} bytes`,
    );
  }
}
