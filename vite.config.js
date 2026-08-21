import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        about: resolve(__dirname, "about.html"),
        zmanim: resolve(__dirname, "zmanim.html"),
        events: resolve(__dirname, "events.html"),
        nashei: resolve(__dirname, "nashei.html"),
        donations: resolve(__dirname, "donations.html"),
        admin: resolve(__dirname, "admin.html"),
      },
    },
  },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
