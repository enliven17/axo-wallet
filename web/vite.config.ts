import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    target: "chrome110",
    outDir: "../app/src/main/assets/web",
    emptyOutDir: true,
  },
});
