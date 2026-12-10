import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2020",
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1100,
    // three.js only powers the landing orb. Keep it out of the preload list so
    // a customer scanning a QR does not download 1 MB of 3D code for a menu.
    modulePreload: {
      resolveDependencies: (_filename, deps) =>
        deps.filter((dep) => !/(^|\/)three-[^/]+\.js$/.test(dep)),
    },
    rollupOptions: {
      output: {
        // Do not group react-dom into the 3D chunk. The old object form did
        // that, so every route statically imported the ~1 MB three.js chunk
        // just to get react-dom.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "vendor";
          if (/[\\/]node_modules[\\/]framer-motion[\\/]/.test(id)) return "motion";
          return undefined;
        },
      },
    },
  },
});
