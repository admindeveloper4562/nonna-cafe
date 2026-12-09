import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PdfSourceMenu, filterPdfMenu, pdfMenuPrice } from "../../apps/web/src/PdfSourceMenu";
import { StagingMenuSourceSchema } from "../../src/shared/staging-menu-source";
import { fetchStagingMenuSourceIfEmpty } from "../../src/client/staging-menu-source";
import { stagingWebsiteReadCredentials } from "../../src/client/staging-website-credentials";
import { fetchPublicMenu } from "../../src/client/public-api";
import type { PublicMenuResponse } from "../../packages/contracts/src";

vi.mock("../../src/client/staging-website-credentials", () => ({ stagingWebsiteReadCredentials: vi.fn() }));
vi.mock("../../src/client/public-api", () => ({ fetchPublicMenu: vi.fn() }));

// Fictional, test-only wire values, never used as the restaurant catalog.
const catalog = StagingMenuSourceSchema.parse({
  sourceSha256: "a".repeat(64), categories: [{ id: "test-category", th: "หมวดทดสอบ", en: "Test category" }],
  items: [{ id: "test-item", category: "test-category", th: "รายการทดสอบ", en: "Test entry",
    priceSatang: 99999, priceUnderReview: true,
    variants: [{ label: "Test variant", priceSatang: 12550, labelUnderReview: false },
      { label: "Unconfirmed variant", priceSatang: null, labelUnderReview: true }] }],
});

function emptyMenu(locale: "th-TH" | "en"): PublicMenuResponse {
  return { locale, categories: [], items: [], pagination: { offset: 0, limit: 1, total: 0, hasMore: false }, syntheticContent: false };
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

it("never requests the private source on an ordinary website document", async () => {
  vi.mocked(stagingWebsiteReadCredentials).mockReturnValue("omit");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await fetchStagingMenuSourceIfEmpty(new AbortController().signal)).toBeNull();
  expect(fetchPublicMenu).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("uses same-origin credentials only after both unfiltered published menus are empty", async () => {
  vi.mocked(stagingWebsiteReadCredentials).mockReturnValue("same-origin");
  vi.mocked(fetchPublicMenu).mockImplementation(async (locale) => emptyMenu(locale));
  const fetch = vi.fn(async () => Response.json(catalog));
  vi.stubGlobal("fetch", fetch);
  const signal = new AbortController().signal;
  expect((await fetchStagingMenuSourceIfEmpty(signal))?.items.length).toBe(1);
  expect(fetchPublicMenu).toHaveBeenCalledWith("th-TH", { limit: 1, signal });
  expect(fetchPublicMenu).toHaveBeenCalledWith("en", { limit: 1, signal });
  expect(fetch).toHaveBeenCalledWith("/api/v1/staging-preview/menu-source", expect.objectContaining({ credentials: "same-origin", cache: "no-store", redirect: "error" }));
  fetch.mockClear();
  vi.mocked(fetchPublicMenu).mockImplementation(async (locale) => ({ ...emptyMenu(locale), pagination: { offset: 0, limit: 1, total: 1, hasMore: true } }));
  expect(await fetchStagingMenuSourceIfEmpty(signal)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  vi.mocked(fetchPublicMenu).mockRejectedValue(new Error("published read unavailable"));
  await expect(fetchStagingMenuSourceIfEmpty(signal)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

it("displays review notices, printed variants and pending prices without making sales claims", () => {
  const html = renderToStaticMarkup(<PdfSourceMenu source={catalog} locale="en" />);
  expect(html).toContain("Private source-PDF review");
  expect(html).toContain("Read only");
  expect(html).toContain("Price under review");
  expect(html).not.toContain("999.99");
  expect(html).toContain(pdfMenuPrice(12550, false, "en"));
  expect(html).toContain("Variant label under review");
  expect(html).toContain("Unconfirmed variant");
  expect(html).toContain("No orders or payments");
  expect(html).not.toContain("Add to cart");
  expect(filterPdfMenu(catalog, "test-category", "test variant")).toHaveLength(1);
  expect(filterPdfMenu(catalog, "test-category", "unknown")).toHaveLength(0);
  expect(filterPdfMenu(catalog, "other-category", "")).toHaveLength(0);
  expect(pdfMenuPrice(null, false, "en")).toBe("Price under review");
});
