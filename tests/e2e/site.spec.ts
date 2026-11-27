import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("Thai homepage uses the selected-photo composition and localized metadata", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page).toHaveTitle(/ความสุขกลางทุ่งนา/);
  await expect(page.locator("html")).toHaveAttribute("lang", "th-TH");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ความสุขกลาง");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/$/);
  const heroPhoto = page.locator('picture[data-asset-id="FB-000012"] img');
  const heroFallback = page.locator(".hero .responsive-photo__fallback");
  await expect.poll(async () => await heroPhoto.isVisible() || await heroFallback.isVisible()).toBe(true);
  if (process.env.NONNA_REQUIRE_LOCAL_MEDIA === "true") {
    await expect(heroPhoto).toBeVisible();
    await expect.poll(() => heroPhoto.evaluate((image: HTMLImageElement) => new URL(image.currentSrc).pathname))
      .toMatch(/\/media\/v0\.1\.0\/NONNA-FB-000012\//);
    await expect.poll(() => heroPhoto.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
});

test("English route refreshes with English content and metadata", async ({ page }) => {
  await page.goto("/en/");

  await expect(page).toHaveTitle(/A little joy, among the fields/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A little joy");
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Experiences" })).toBeVisible();
  const loadedFamilies = await page.evaluate(async () => {
    const expected = [
      ["Noto Serif Thai", "ความสุข"],
      ["IBM Plex Sans Thai", "แนวคิด"],
      ["Cormorant Garamond", "NONNA"],
      ["Inter", "NONNA"],
    ] as const;
    return Promise.all(expected.map(async ([family, sample]) => {
      const faces = await document.fonts.load(`400 16px "${family}"`, sample);
      return [family, faces.length > 0] as const;
    }));
  });
  expect(Object.fromEntries(loadedFamilies)).toEqual({
    "Noto Serif Thai": true,
    "IBM Plex Sans Thai": true,
    "Cormorant Garamond": true,
    Inter: true,
  });
});

test("unapproved reservation details remain an honest development page", async ({ page }) => {
  await page.goto("/en/reservations");
  await expect(page.getByRole("heading", { level: 1, name: "Reservations" })).toBeVisible();
  await expect(page.getByText(/not active/)).toBeVisible();
  await expect(page.getByRole("form")).toHaveCount(0);
});

test("mobile navigation opens, changes route and closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "เปิดเมนูหลัก" }).click();

  const navigation = page.getByRole("dialog", { name: "เมนูหลัก" });
  await expect(navigation).toBeVisible();
  await navigation.getByRole("link", { name: /ประสบการณ์/ }).click();
  await expect(page).toHaveURL(/\/experiences$/);
  await expect(navigation).not.toBeVisible();
});

test("gallery lightbox opens and closes with the keyboard", async ({ page }) => {
  await page.goto("/en/gallery");
  await page.getByRole("button", { name: /Open photo/ }).first().click();
  const lightbox = page.getByRole("dialog");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.getByRole("button", { name: "Next photo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lightbox).not.toBeVisible();
});

test("reduced motion leaves the page readable and removes smooth scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  expect(await page.locator("html").evaluate((element) => getComputedStyle(element).scrollBehavior)).toBe("auto");
});

test("Thai homepage passes axe at desktop and mobile widths", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations, JSON.stringify(results.violations.map(({ id, impact, help }) => ({ id, impact, help })), null, 2)).toEqual([]);
  }
});

test("no-JavaScript fallback retains essential content", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "ความสุขกลางทุ่งนา" })).toBeVisible();
  await expect(page.locator("main.static-fallback")).toContainText("ยังไม่เปิดรับจอง");
  await context.close();
});
