import { defineConfig } from "@playwright/test";

const isolatedOwnerSetup = process.env.NONNA_E2E_OWNER_SETUP === "true";
const testOrigin = isolatedOwnerSetup ? "http://127.0.0.2:5174" : "http://127.0.0.1:5174";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: isolatedOwnerSetup ? 0 : process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: testOrigin,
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
    url: testOrigin,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
