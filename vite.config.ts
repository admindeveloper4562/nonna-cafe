import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare({
    viteEnvironment: { name: "worker" },
    persistState: process.env.NONNA_E2E === "true" ? { path: ".local/e2e-state" } : true,
  })],
});
