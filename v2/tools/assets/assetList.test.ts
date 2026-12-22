import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildManifest, collectAssets } from "./assetList.ts";

describe("asset list", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "asset-list-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  function writeAsset(path: string, content: string) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }

  it("holds only the files v2 uses, in path order", () => {
    for (const path of [
      "maps/a.tmj",
      "data/x/y.json",
      "sprites/c/c.png",
      "embed.go",
      "fonts/F.ttf",
      "sprites/notes.txt",
    ]) {
      writeAsset(path, "hello");
    }

    // 2cf24dba is how the SHA-256 of "hello" starts.
    expect(collectAssets(dir)).toEqual([
      { path: "data/x/y.json", bytes: 5, hash: "2cf24dba" },
      { path: "maps/a.tmj", bytes: 5, hash: "2cf24dba" },
      { path: "sprites/c/c.png", bytes: 5, hash: "2cf24dba" },
    ]);
  });

  it("gives a file a new hashed URL only when its content changes", () => {
    const hashedUrl = () =>
      buildManifest(collectAssets(dir), { hashed: true })["maps/a.tmj"].url;

    writeAsset("maps/a.tmj", "hello");
    expect(hashedUrl()).toBe("assets/maps/a-2cf24dba.tmj");

    writeAsset("maps/a.tmj", "hello!");
    expect(hashedUrl()).not.toBe("assets/maps/a-2cf24dba.tmj");

    writeAsset("maps/a.tmj", "hello");
    expect(hashedUrl()).toBe("assets/maps/a-2cf24dba.tmj");
  });
});
