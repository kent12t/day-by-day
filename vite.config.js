import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: {
    outDir: "dist",
  },
  server: {
    port: 3000,
  },
  plugins: [
    // Installable and fully offline: the service worker precaches the whole build (app, prompts,
    // icons, fonts). There is no runtime caching because the app makes no network requests of its own.
    // autoUpdate swaps in a new version on the next launch, never mid-entry.
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script",
      includeManifestIcons: false,
      manifest: {
        id: "/",
        name: "Day by Day",
        short_name: "Day by Day",
        description: "One question a day, on a page of its own. A private journal that works offline.",
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#d3d8cd",
        theme_color: "#d3d8cd",
        categories: ["lifestyle", "health"],
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/day-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,json,png,svg,woff2,webmanifest}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
});
