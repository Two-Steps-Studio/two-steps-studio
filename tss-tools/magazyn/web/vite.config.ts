import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const server = "http://localhost:3020";

export default defineConfig({
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 3021, proxy: { "/api": server, "/auth": server, "/files": server, "/thumbs": server } },
});
