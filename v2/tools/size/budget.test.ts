import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkBudget, measureBundle } from "./budget.ts";

describe("bundle size budget", () => {
  it("accepts a bundle of exactly the budget", () => {
    expect(() => checkBudget(250_000)).not.toThrow();
  });

  it("rejects a bundle one byte over the budget", () => {
    expect(() => checkBudget(250_001)).toThrow(
      "bundle is 250001 bytes gzipped, over the budget of 250000 bytes by 1 bytes",
    );
  });
});

describe("bundle measurement", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "bundle-size-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  it("counts only JavaScript, in subfolders too", () => {
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "assets", "index.js"), "spin();\n".repeat(500));
    writeFileSync(join(dir, "index.html"), "<!doctype html>");
    writeFileSync(join(dir, "icon.png"), "not really a picture");

    const { files, raw, gzip } = measureBundle(dir);

    expect(files.map((file) => file.path)).toEqual(["assets/index.js"]);
    expect(raw).toBe(4000);
    expect(gzip).toBeGreaterThan(0);
    expect(gzip).toBeLessThan(4000);
  });

  it("treats a missing folder as an error, not an empty bundle", () => {
    expect(() => measureBundle(join(dir, "missing"))).toThrow("ENOENT");
  });

  it("treats a folder without JavaScript as an error, not an empty bundle", () => {
    writeFileSync(join(dir, "index.html"), "<!doctype html>");
    expect(() => measureBundle(dir)).toThrow("has no .js files");
  });
});
