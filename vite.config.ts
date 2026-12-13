import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const root = import.meta.dirname

// Chrome extension build: two extension pages (popup + annotator).
// The service worker and the injected capture script are plain JS in /public
// and are copied to dist/ untouched. Load dist/ via chrome://extensions.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  base: "./",
  resolve: {
    alias: {
      "@": resolve(root, "./src"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: mode === "development",
    minify: mode !== "development",
    rollupOptions: {
      input: {
        popup: resolve(root, "popup.html"),
        annotator: resolve(root, "annotator.html"),
      },
    },
  },
}))
