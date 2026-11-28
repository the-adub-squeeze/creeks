import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Project Pages URL: https://<user>.github.io/creeks/
// Override with VITE_BASE=/ for a custom domain or user site root.
const base = process.env.VITE_BASE ?? "/creeks/";

export default defineConfig({
  plugins: [react()],
  base,
  server: {
    host: "0.0.0.0",
    port: 4173,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
  },
  build: {
    rollupOptions: {
      output: {
        // Packages that ship from `.dist/` must not produce leading-dot filenames —
        // GitHub Pages refuses to serve those assets (404).
        sanitizeFileName(name) {
          return name.replace(/^\.+/, "");
        },
      },
    },
  },
});
