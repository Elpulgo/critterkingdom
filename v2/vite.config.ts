import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { assetsPlugin } from "./tools/assets/vitePlugin.ts";

export default defineConfig({
  plugins: [assetsPlugin(fileURLToPath(new URL("../assets", import.meta.url)))],
  test: {
    environment: "node",
  },
});
