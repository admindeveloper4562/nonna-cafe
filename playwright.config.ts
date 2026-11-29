import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:5174",
    browserName: "chromium",
    headless: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium" },
    { name: "firefox", testMatch: "**/cross-browser.spec.ts", use: { browserName: "firefox" } },
    { name: "webkit", testMatch: "**/cross-browser.spec.ts", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: "http://127.0.0.1:5174",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
