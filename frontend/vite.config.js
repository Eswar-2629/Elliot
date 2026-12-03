import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backendTarget = process.env.API_PROXY_TARGET || "http://127.0.0.1:8000";
const apiProxy = { target: backendTarget, changeOrigin: true };

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": apiProxy,
      "/conversations": apiProxy,
      "/documents": apiProxy,
      "/interviews": apiProxy,
      "/jobs": apiProxy,
      "/memories": apiProxy,
      "/memory-settings": apiProxy,
      "/news": apiProxy,
      "/profile": apiProxy,
      "/reminders": apiProxy,
      "/tracker": apiProxy,
      "/ws": { ...apiProxy, ws: true },
    },
  },
});
