import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["dist/"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // Rules are pure game logic: no drawing, no page and no other layer.
    files: ["src/rules/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^three(/|$)",
              message: "src/rules/ must not use three.js; draw in src/render/.",
            },
            {
              regex: "^\\.{0,2}/(.*/)?(render|ui|app|assets)(/|$)",
              message:
                "src/rules/ must not import from src/render/, src/ui/, src/app/ or src/assets/.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        {
          globals: ["window", "document", "navigator", "localStorage"].map(
            (name) => ({
              name,
              message: "src/rules/ must not touch the DOM.",
            }),
          ),
        },
      ],
    },
  },
);
