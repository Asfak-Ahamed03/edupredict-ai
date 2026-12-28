/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// In dev, /api calls are forwarded to the FastAPI server, so no CORS setup is needed.
// 127.0.0.1 rather than "localhost": on Windows, Node resolves localhost to IPv6 (::1)
// first, while uvicorn listens on IPv4 only, which makes every API call fail.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
