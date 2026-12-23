import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { assetsPlugin } from "./tools/assets/vitePlugin.ts";
import { pwaPlugin } from "./tools/pwa/vitePlugin.ts";

export default defineConfig({
  plugins: [
    assetsPlugin(fileURLToPath(new URL("../assets", import.meta.url))),
    pwaPlugin(fileURLToPath(new URL("../web/icons", import.meta.url))),
  ],
  test: {
    environment: "node",
  },
});
