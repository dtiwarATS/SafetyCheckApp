import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async ({ command, mode }) => {
  // config/schema.ts falls back to http://localhost:3978 — fine for `tauri dev`, but a
  // packaged agent without an API URL would silently never deliver SOS.
  if (command === "build") {
    const env = loadEnv(mode, ".", "VITE_");
    if (!env.VITE_API_BASE_URL?.trim()) {
      throw new Error(
        "VITE_API_BASE_URL is not set. Copy .env.example to .env and set the API URL before building.",
      );
    }
  }

  return {
  plugins: [react()],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
  };
});
