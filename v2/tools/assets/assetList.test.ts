import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectAssets } from "./assetList.ts";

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
      "models/fox.glb",
      "models/fox.blend",
      "sprites/fox.glb",
    ]) {
      writeAsset(path, "hello");
    }

    // 2cf24dba is how the SHA-256 of "hello" starts.
    expect(collectAssets(dir)).toEqual([
      { path: "data/x/y.json", bytes: 5, hash: "2cf24dba" },
      { path: "fonts/F.ttf", bytes: 5, hash: "2cf24dba" },
      { path: "maps/a.tmj", bytes: 5, hash: "2cf24dba" },
      { path: "sprites/c/c.png", bytes: 5, hash: "2cf24dba" },
    ]);
  });

  it("leaves out the drawings of the characters, and keeps the other pictures", () => {
    for (const path of [
      "sprites/critters/fox/fox.json",
      "sprites/critters/fox/down_body.png",
      "sprites/npcs/mayor_owl/mayor_owl.json",
      "sprites/npcs/mayor_owl/down_body.png",
      "sprites/enemies/sulky_slime/sulky_slime.json",
      "sprites/enemies/sulky_slime/down_body.png",
      "sprites/hats/leaf_crown.png",
      "sprites/emotes/heart.png",
      "sprites/portraits/mayor_owl_happy.png",
    ]) {
      writeAsset(path, "hello");
    }

    expect(collectAssets(dir).map(({ path }) => path)).toEqual([
      "sprites/emotes/heart.png",
      "sprites/hats/leaf_crown.png",
      "sprites/portraits/mayor_owl_happy.png",
    ]);
  });
});
