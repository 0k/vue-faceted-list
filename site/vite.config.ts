import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

// The examples use the built package through its public entries, like any consumer.
export default defineConfig({
  root: here("."),
  base: "./",
  plugins: [vue()],
  resolve: {
    alias: [
      { find: "@0k/vue-faceted-list/style.css", replacement: here("../dist/style.css") },
      { find: "@0k/vue-faceted-list", replacement: here("../dist/index.js") },
    ],
  },
  cacheDir: ".vite",
  server: { host: "127.0.0.1", fs: { allow: [here("..")] } },
  build: { target: "chrome91", outDir: "dist", emptyOutDir: true, sourcemap: false },
});
