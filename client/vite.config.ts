import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ command, isPreview }) => ({
  base: command === "serve" && !isPreview ? "/pratise-intonation/" : "./",
  // 单文件插件会把 base 设回 "./"，只在构建时启用。
  plugins: [vue(), command === "build" && viteSingleFile()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/pratise-intonation/api/": {
        target: "http://127.0.0.1:8000",
        rewrite: (path) => path.slice("/pratise-intonation".length),
      },
    },
  },
  build: {
    target: "es2020",
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
  },
}));
