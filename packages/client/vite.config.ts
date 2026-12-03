import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the Worker runs under `wrangler dev` on 8787.
    proxy: {
      "/api": { target: "http://localhost:8787", ws: true },
    },
  },
});
