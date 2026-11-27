import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Backend слушает 8011, dev-сервер — 5181.
// WebSocket проксируется, поэтому фронтенд всегда подключается к своему origin.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5181,
    strictPort: true,
    proxy: {
      "/api": { target: "http://127.0.0.1:8011", changeOrigin: true },
      "/ws": { target: "ws://127.0.0.1:8011", ws: true, changeOrigin: true },
    },
  },
  preview: {
    port: 5181,
    strictPort: true,
    proxy: {
      "/api": { target: "http://127.0.0.1:8011", changeOrigin: true },
      "/ws": { target: "ws://127.0.0.1:8011", ws: true, changeOrigin: true },
    },
  },
});
