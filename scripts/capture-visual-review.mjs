import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const baseURL = "http://127.0.0.1:5173";
const outputDir = resolve(process.env.NONNA_SCREENSHOT_DIR || ".local/evidence/visual-review");
const viewports = [
  ["desktop-1440x900", 1440, 900],
  ["desktop-1920x1080", 1920, 1080],
  ["ipad-landscape-1366x1024", 1366, 1024],
  ["ipad-portrait-820x1180", 820, 1180],
  ["mobile-390x844", 390, 844],
];

await mkdir(outputDir, { recursive: true });
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"], { stdio: "ignore" });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) throw new Error(`Vite exited with status ${server.exitCode}`);
    let response;
    try {
      response = await fetch(baseURL);
    } catch {
      response = null;
    }
    ready = response?.ok ?? false;
    if (ready) break;
    await delay(500);
  }
  assert(ready, `Vite did not become ready at ${baseURL}`);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  for (const [name, width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(baseURL, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => document.fonts.ready);
    const hero = page.locator('picture[data-asset-id="FB-000012"] img');
    await hero.waitFor({ state: "visible" });
    await page.waitForFunction(() => {
      const image = document.querySelector('picture[data-asset-id="FB-000012"] img');
      return Boolean(image?.complete && image.naturalWidth > 0);
    });
    const path = join(outputDir, `${name}.jpg`);
    await page.screenshot({ path, type: "jpeg", quality: 84 });
    console.log(`${width}x${height} ${path}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await page.locator("img").evaluateAll(async (images) => {
    await Promise.all(images.map(async (image) => {
    image.loading = "eager";
      if (!image.complete) await new Promise((resolve) => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
      });
      if (image.naturalWidth) await image.decode();
    }));
  });
  await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
  const brokenImages = await page.locator("img").evaluateAll((images) => images.filter((image) => image.naturalWidth === 0).map((image) => image.alt || image.currentSrc || image.src));
  assert.deepEqual(brokenImages, [], "full-page visual capture found broken images");
  const fullPagePath = join(outputDir, "homepage-full.jpg");
  await page.screenshot({ path: fullPagePath, type: "jpeg", quality: 84, fullPage: true });
  console.log(`full-page ${fullPagePath}`);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
