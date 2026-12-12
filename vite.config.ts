/*
 * Build the React/Tailwind client and configure development-only HMR.
 * Production runs Express against dist and does not import Vite.
 */
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    // Serve PDF.js directly in development. The content server blocks .vite URLs.
    optimizeDeps: { exclude: ["pdfjs-dist"] },
    // The server-rendered catalogue also uses the React catalogue's PDF dialog.
    build: {
      rolldownOptions: {
        input: { index: "index.html", "specification-dialog": "src/specification-dialog.ts" },
        output: {
          entryFileNames: ({ name }) => name === "specification-dialog"
            ? "assets/specification-dialog.js"
            : "assets/[name]-[hash].js",
        },
      },
    },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL(".", import.meta.url)),
      },
    },
    server: {
      /* Some hosted development environments cannot use file watching.
       * Keep the explicit opt-out separate from production's static Express delivery.
       */
      hmr: process.env.DISABLE_HMR !== "true",
      /* Disable the watcher together with HMR; normal local development keeps both enabled. */
      watch: process.env.DISABLE_HMR === "true" ? null : {},
    },
  };
});
