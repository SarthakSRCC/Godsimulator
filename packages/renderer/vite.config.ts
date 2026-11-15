import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  publicDir: "public",
  build: {
    outDir: "dist-preview",
    emptyOutDir: true,
    rollupOptions: { input: "index.html" }
  }
});
