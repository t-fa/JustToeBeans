import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the client runs on Vite (5173) and forwards API and image
// requests to the Express server (3000).
const apiTarget = `http://localhost:${process.env.API_PORT ?? 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": apiTarget,
      "/images": apiTarget,
    },
  },
});
