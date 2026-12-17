import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
    restoreMocks: true
  },
  resolve: {
    alias: {
      "@socialmanager/types": fileURLToPath(new URL("./packages/types/src/index.ts", import.meta.url)),
      "@socialmanager/core": fileURLToPath(new URL("./packages/core/src", import.meta.url)),
      "@socialmanager/ui": fileURLToPath(new URL("./packages/ui/src", import.meta.url))
    }
  }
});
