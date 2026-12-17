import { defineConfig } from "vite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@socialmanager/types": resolve(projectRoot, "packages/types/src/index.ts"),
      "@socialmanager/core": resolve(projectRoot, "packages/core/src"),
      "@socialmanager/ui": resolve(projectRoot, "packages/ui/src"),
    },
  },
  build: {
    target: "es2020",
    sourcemap: true,
    minify: "esbuild",
    lib: {
      entry: resolve(projectRoot, "packages/sdk/src/index.ts"),
      name: "SocialmanagerMessagingSDK",
      formats: ["es", "iife"],
      fileName: (format) => format === "iife" ? "widget.js" : "index.js"
    },
    rollupOptions: {
      output: { inlineDynamicImports: true, exports: "named" }
    }
  }
});
