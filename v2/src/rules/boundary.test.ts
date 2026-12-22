import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/** Lints source as if it were the given file, with the real eslint.config.js. */
async function brokenLintRules(filePath: string, source: string) {
  const results = await new ESLint().lintText(source, { filePath });
  return results.flatMap((result) => result.messages.map((m) => m.ruleId));
}

describe("src/rules boundary", () => {
  const importsThree = "import * as THREE from 'three';\nTHREE.warn('');\n";

  it("rejects three.js in rules code", async () => {
    expect(await brokenLintRules("src/rules/probe.ts", importsThree)).toEqual([
      "no-restricted-imports",
    ]);
  });

  it("allows three.js in render code", async () => {
    expect(await brokenLintRules("src/render/probe.ts", importsThree)).toEqual(
      [],
    );
  });

  it("rejects the asset loader in rules code", async () => {
    expect(
      await brokenLintRules(
        "src/rules/probe.ts",
        'import { createAssetLoader } from "../assets/loader";\ncreateAssetLoader;\n',
      ),
    ).toContain("no-restricted-imports");
  });

  it("rejects reading the DOM in rules code", async () => {
    expect(
      await brokenLintRules("src/rules/probe.ts", "document.title;\n"),
    ).toContain("no-restricted-globals");
  });
});
