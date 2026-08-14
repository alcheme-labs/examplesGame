import { defineConfig } from "vite";

export default defineConfig({
  build: {
    copyPublicDir: false
  },
  ssr: {
    noExternal: ["js-sha256"]
  }
});
