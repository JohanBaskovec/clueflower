import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the game server runs on 3001; Socket.IO goes through Vite.
    proxy: {
      "/socket.io": { target: "http://localhost:3001", ws: true },
    },
  },
});
