import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("Thai homepage uses the selected-photo composition and localized metadata", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page).toHaveTitle(/ความสุขกลางทุ่งนา/);
  await expect(page.locator("body")).not.toContainText(/FB-\d{6}/);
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

test("public footer keeps the truthful pending state when restaurant settings are unavailable", async ({ page }) => {
  await page.route((url) => new URL(url).pathname === "/api/v1/public/restaurant-settings", async (route) => {
    await route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "The requested resource was not found.", requestId: "footer-settings-0001" } });
  });

  await page.goto("/en/");
  await expect(page.locator(".site-footer")).toContainText("Location awaiting confirmation");
});

test("public footer shows only configured public contact and social fields", async ({ page }) => {
  const publishedSettings: Record<string, unknown> = {
    revision: 4,
    locale: "en",
    displayName: "Synthetic local venue",
    phone: "+66000000000",
    email: "contact@example.invalid",
    address: "Synthetic address; not restaurant information",
    directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed", opensAt: null, closesAt: null })),
    socialLinks: { facebook: "https://example.invalid/nonna", instagram: null, tiktok: null, line: null },
    icePolicy: { mode: "unconfigured" },
    takeawayPackagingPolicy: { mode: "unconfigured" },
    payment: { acceptedMethods: ["bank_transfer"], bankName: "Private bank name", accountHolderName: "Private account", bankAccountNumber: "1234567890", promptPayIdentifier: null, instructions: null, approvedQrUrl: null, promptPayLedgerMethod: null },
    synthetic: true,
  };
  await page.route((url) => new URL(url).pathname === "/api/v1/public/restaurant-settings", async (route) => route.fulfill({ json: publishedSettings }));
  await page.goto("/en/");

  const footer = page.locator(".site-footer");
  await expect(footer).toContainText("Synthetic local venue");
  await expect(footer).toContainText("Synthetic address; not restaurant information");
  await expect(footer.getByRole("link", { name: "+66000000000" })).toHaveAttribute("href", "tel:+66000000000");
  await expect(footer.getByRole("link", { name: "contact@example.invalid" })).toHaveAttribute("href", "mailto:contact@example.invalid");
  await expect(footer.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "https://example.invalid/nonna");
  await expect(footer.getByRole("note")).toContainText("Synthetic local settings, not restaurant-approved information.");
  await expect(footer).not.toContainText("Private bank name");
  await expect(footer).not.toContainText("1234567890");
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

test("reservation page stays unavailable until a real privacy notice is published", async ({ page }) => {
  await page.goto("/en/reservations");
  await expect(page.getByRole("heading", { level: 1, name: "Reservations" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText(/synthetic development data/);
  await expect(page.getByText("No privacy notice is currently published, so requests cannot be submitted.")).toBeVisible();
  await expect(page.getByRole("link", { name: "View the privacy notice" })).toHaveAttribute("href", "/en/policies/privacy");
  await expect(page.getByLabel("Contact name")).toHaveCount(0);
});

test("public menu API returns localized published entries and never returns drafts", async ({ request }) => {
  const thai = await request.get("/api/v1/public/menu?locale=th-TH");
  expect(thai.status()).toBe(200);
  const menu = await thai.json();
  expect(menu.locale).toBe("th-TH");
  expect(menu.categories).toHaveLength(7);
  expect(menu.items.some((item: { slug: string }) => item.slug === "sample-dessert")).toBe(true);
  expect(menu.items.every((item: { synthetic: boolean; priceSatang: number }) => item.synthetic && Number.isInteger(item.priceSatang))).toBe(true);
  expect(menu.items.some((item: { imageId: string | null }) => item.imageId === "FB-000035")).toBe(true);
  expect(JSON.stringify(menu)).not.toContain("originalFilename");
  expect(thai.headers()["cache-control"]).toBe("no-store");

  const english = await request.get("/api/v1/public/menu?locale=en&q=coffee&category=coffee");
  expect(english.status()).toBe(200);
  const filtered = await english.json();
  expect(filtered.categories.find((item: { slug: string }) => item.slug === "coffee").name).toBe("Coffee");
  expect(filtered.items.map((item: { name: string }) => item.name)).toEqual(["Sample coffee"]);

  const unknownCategory = await request.get("/api/v1/public/menu?category=unknown");
  expect(unknownCategory.status()).toBe(404);
  expect((await unknownCategory.json()).requestId).toBeTruthy();
  expect((await request.get("/api/v1/public/menu?locale=de-DE")).status()).toBe(400);
  expect((await request.get("/api/v1/public/menu?limit=0")).status()).toBe(400);
});

test("public page and experiences APIs expose only published localized projections", async ({ request }) => {
  const page = await request.get("/api/v1/public/pages/our-story?locale=en");
  expect(page.status()).toBe(200);
  expect(await page.json()).toMatchObject({ slug: "our-story", title: "Sample story", synthetic: true });
  expect((await request.get("/api/v1/public/pages/fixture-only?locale=th-TH")).status()).toBe(404);
  const experiences = await request.get("/api/v1/public/experiences?locale=en");
  expect(experiences.status()).toBe(200);
  expect(await experiences.json()).toMatchObject({ locale: "en", items: [{ slug: "sample-evening", synthetic: true }] });
});

test("predefined CMS routes render their Thai and English published pages", async ({ page }) => {
  const requests: Array<{ slug: string; locale: string }> = [];
  let unavailableSlug: string | null = null;
  await page.route("**/api/v1/public/pages/**", async (route) => {
    const url = new URL(route.request().url());
    const slug = url.pathname.split("/").at(-1)!;
    const locale = url.searchParams.get("locale")!;
    requests.push({ slug, locale });
    if (slug === unavailableSlug) {
      await route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "The published page was not found.", requestId: "route-test-0001" } });
      return;
    }
    await route.fulfill({ json: {
      slug, locale, revision: 1, title: `CMS ${locale} ${slug}`, description: `Published ${locale} ${slug}`,
      blocks: [{ type: "paragraph", text: `Published content for ${locale} ${slug}.` }], synthetic: false,
    } });
  });
  await page.route((url) => new URL(url).pathname === "/api/v1/public/restaurant-settings", async (route) => {
    const locale = new URL(route.request().url()).searchParams.get("locale") as "th" | "en";
    await route.fulfill({ json: {
      revision: 1, locale, displayName: null, phone: null, email: null, address: null, directionsUrl: null,
      openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
      socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, dateOverrides: [],
      parkingInstructions: null, icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" }, synthetic: true,
    } });
  });

  const routes = [
    ["/events", "events", "th-TH"], ["/journal", "journal", "th-TH"], ["/contact", "contact", "th-TH"], ["/visit", "visit", "th-TH"],
    ["/policies/privacy", "privacy", "th-TH"], ["/policies/terms", "terms", "th-TH"],
    ["/en/events", "events", "en"], ["/en/journal", "journal", "en"], ["/en/contact", "contact", "en"], ["/en/visit", "visit", "en"],
    ["/en/policies/privacy", "privacy", "en"], ["/en/policies/terms", "terms", "en"],
  ] as const;
  for (const [path, slug, locale] of routes) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1, name: `CMS ${locale} ${slug}` })).toBeVisible();
    await expect(page.locator(".cms-public-page")).toContainText(`Published content for ${locale} ${slug}.`);
    if (slug === "visit") {
      await expect(page.locator(".visit-page .visit-settings")).toBeVisible();
      await expect(page.locator(".visit-page .visit-settings")).toContainText(locale === "en" ? "Location awaiting confirmation" : "สถานที่ตั้งรอการยืนยัน");
      await expect(page.locator(".visit-page .feedback-synthetic")).toBeVisible();
    }
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${new URL(page.url()).origin}${path}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    expect(requests).toContainEqual({ slug, locale });
  }

  unavailableSlug = "privacy";
  await page.goto("/en/policies/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  expect(requests.at(-1)).toEqual({ slug: "privacy", locale: "en" });
  await expect(page.getByText("Restaurant-reviewed information is not available yet, so this page is not active.")).toBeVisible();
  await expect(page.locator(".cms-public-page")).toHaveCount(0);
  await page.goto("/policies/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "นโยบายความเป็นส่วนตัว" })).toBeVisible();
  await expect(page.locator(".status-page__lead")).toHaveText("หน้านี้ยังไม่มีข้อมูลที่ร้านตรวจทานแล้ว จึงยังไม่เปิดใช้งาน");
  await expect(page.locator(".cms-public-page")).toHaveCount(0);

  unavailableSlug = "missing-page";
  await page.goto("/missing-page");
  await expect(page.getByRole("heading", { level: 1, name: "ไม่พบหน้านี้" })).toBeVisible();
  expect(requests.at(-1)).toEqual({ slug: "missing-page", locale: "th-TH" });
  await page.goto("/en/missing-page");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  expect(requests.at(-1)).toEqual({ slug: "missing-page", locale: "en" });
  const requestsBeforeNestedUnknownPath = requests.length;
  await page.goto("/unrecognized/path");
  await expect(page.getByRole("heading", { level: 1, name: "ไม่พบหน้านี้" })).toBeVisible();
  await page.goto("/en/unrecognized/path");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  expect(requests).toHaveLength(requestsBeforeNestedUnknownPath);
});

test("contact form stays disabled until a localized privacy notice is published", async ({ page }) => {
  for (const [path, heading, unavailable] of [
    ["/contact", "ติดต่อ NONNA", "ยังส่งข้อความไม่ได้"],
    ["/en/contact", "Contact NONNA", "Message submission is unavailable"],
  ]) {
    await page.goto(path);
    const contact = page.locator(".contact-page");
    await expect(contact.getByRole("heading", { name: heading })).toBeVisible();
    await expect(contact.getByRole("status")).toContainText(unavailable);
    await expect(contact.getByRole("button", { name: /ส่งข้อความ|Send message/ })).toBeDisabled();
  }
});

test("admin APIs deny requests without a development session", async ({ request }) => {
  const response = await request.get("/api/v1/admin/menu");
  expect(response.status()).toBe(401);
  expect(await response.json()).toMatchObject({ code: "UNAUTHORIZED", requestId: expect.any(String) });
});

test("digital menu searches, filters categories and opens an accessible item dialog", async ({ page }) => {
  await page.goto("/en/menu");
  await expect(page).toHaveTitle(/Digital menu/);
  await expect(page.getByRole("heading", { level: 1, name: "A taste of NONNA" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText(/development examples/);
  await expect(page.getByRole("button", { name: /Sample coffee/ })).toBeVisible();
  await page.getByRole("button", { name: "Coffee", exact: true }).click();
  await expect(page.getByRole("button", { name: /Sample coffee/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Sample dessert/ })).toHaveCount(0);
  await page.getByLabel("Search menu").fill("no matching menu item");
  await expect(page.getByRole("heading", { level: 2, name: "No items found" })).toBeVisible();
  await page.getByLabel("Search menu").fill("");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: /Sample dessert/ }).click();
  const detail = page.getByRole("dialog");
  await expect(detail.getByRole("heading", { name: "Sample dessert" })).toBeVisible();
  await expect(detail.getByText(/Ingredients and allergen information await confirmation/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detail).not.toBeVisible();
});

test("interior page navigation keeps readable contrast on linen backgrounds", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/menu");

  await expect(page.locator(".site-header")).toHaveCSS("color", "rgb(38, 59, 42)");
  await expect(page.locator(".menu-toggle")).toHaveCSS("color", "rgb(38, 59, 42)");
});

test("mobile navigation opens and renders the CMS intro with published experiences", async ({ page }) => {
  await page.route((url) => ["/api/v1/public/pages/experiences", "/api/v1/public/experiences"].includes(new URL(url).pathname), async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("locale") !== "th-TH") return route.continue();
    if (url.pathname.endsWith("/pages/experiences")) {
      await route.fulfill({ json: {
        slug: "experiences", locale: "th-TH", revision: 1, title: "บทนำ CMS ตัวอย่าง",
        description: "เนื้อหาสังเคราะห์สำหรับทดสอบ", blocks: [{ type: "paragraph", text: "บทนำที่เผยแพร่จาก CMS" }], synthetic: true,
      } });
      return;
    }
    await route.fulfill({ json: {
      locale: "th-TH", items: [{
        slug: "sample-evening", locale: "th-TH", revision: 1, title: "ประสบการณ์สังเคราะห์ที่เผยแพร่",
        description: "ตัวอย่างสำหรับทดสอบ", blocks: [{ type: "paragraph", text: "รายละเอียดประสบการณ์จาก CMS" }], synthetic: true,
      }],
    } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "เปิดเมนูหลัก" }).click();

  const navigation = page.getByRole("dialog", { name: "เมนูหลัก" });
  await expect(navigation).toBeVisible();
  await navigation.getByRole("link", { name: /ประสบการณ์/ }).click();
  await expect(page).toHaveURL(/\/experiences$/);
  await expect(page.getByRole("heading", { name: "บทนำ CMS ตัวอย่าง" })).toBeVisible();
  const collection = page.getByRole("region", { name: "ประสบการณ์ที่เผยแพร่" });
  await expect(collection.getByRole("heading", { name: "ประสบการณ์สังเคราะห์ที่เผยแพร่" })).toBeVisible();
  await expect(collection).toContainText("รายละเอียดประสบการณ์จาก CMS");
  await expect(collection.getByRole("note")).toContainText(/ตัวอย่างสำหรับพัฒนาระบบ/);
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
  await expect(page.getByRole("heading", { level: 1, name: "NONNA" })).toBeVisible();
  const thaiContent = page.getByRole("main");
  await expect(thaiContent).toContainText("หน้านี้แสดงข้อมูลแบบอ่านอย่างเดียว");
  await expect(thaiContent.getByRole("link", { name: "เมนู", exact: true })).toHaveAttribute("href", "/browse/menu");
  await thaiContent.getByRole("link", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(/\/browse\/en$/);
  await expect(page.getByRole("main")).toContainText("This read-only view does not submit requests or bookings.");
  await context.close();
});
