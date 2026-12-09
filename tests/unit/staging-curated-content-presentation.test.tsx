// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CuratedPreviewPage, CuratedPreviewDetails } from "../../apps/web/src/CuratedPreviewContent";
import { CuratedDetailsSchema, CuratedPageSchema } from "../../src/shared/staging-curated-content";
import { fetchCuratedPage, loadPreviewRestaurantDetails } from "../../src/client/staging-curated-content";
import { stagingWebsiteReadCredentials } from "../../src/client/staging-website-credentials";

vi.mock("../../src/client/staging-website-credentials", () => ({ stagingWebsiteReadCredentials: vi.fn() }));
const source = "reviewed-private-staging";
const page = CuratedPageSchema.parse({ source, locale: "en", slug: "gallery", title: "Test gallery", paragraphs: ["Test copy"],
  photos: [{ id: "test-photo", alt: "Test abstract swatch", width: 2, height: 2,
    src: `/api/v1/staging-preview/curated/photo/gallery/en/test-photo/${"a".repeat(64)}.webp` }] });
const details = CuratedDetailsSchema.parse({ source, locale: "en", displayName: "Test venue", address: "Test-only address",
  phone: null, directionsUrl: null, parking: "Test parking information", socialLinks: { facebook: null, instagram: null, line: null, tiktok: null },
  openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "open", opensAt: "09:00", closesAt: "17:00" })) });
const published = { revision: 1, locale: "en", displayName: "Published test venue", address: "Published test address", phone: null, email: null,
  directionsUrl: null, openingHours: details.openingHours, socialLinks: details.socialLinks, synthetic: false,
  icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" } };
const missing = () => Response.json({ code: "NOT_FOUND", message: "Restaurant details have not been published.", requestId: "test-request" }, { status: 404 });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

it("never asks for curated data on ordinary documents and uses same-origin authenticated reads on Preview", async () => {
  const fetch = vi.fn(async () => Response.json(page));
  vi.stubGlobal("fetch", fetch);
  vi.mocked(stagingWebsiteReadCredentials).mockReturnValue("omit");
  expect(await fetchCuratedPage("gallery", "en")).toBeNull();
  expect(await loadPreviewRestaurantDetails("en")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  vi.mocked(stagingWebsiteReadCredentials).mockReturnValue("same-origin");
  expect(await fetchCuratedPage("gallery", "en")).toEqual(page);
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/v1/staging-preview/curated/page/gallery/en", expect.objectContaining({ credentials: "same-origin", mode: "same-origin", cache: "no-store", redirect: "error" }));
});

it("prefers the published profile and only requests private details on the explicit missing publication response", async () => {
  vi.mocked(stagingWebsiteReadCredentials).mockReturnValue("same-origin");
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(published));
  vi.stubGlobal("fetch", fetch);
  expect(await loadPreviewRestaurantDetails("en")).toMatchObject({ kind: "published", value: { displayName: "Published test venue" } });
  expect(fetch).toHaveBeenCalledOnce();
  fetch.mockClear().mockResolvedValueOnce(missing()).mockResolvedValueOnce(Response.json(details));
  expect(await loadPreviewRestaurantDetails("en")).toEqual({ kind: "curated", value: details });
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/api/v1/public/restaurant-settings?locale=en", "/api/v1/staging-preview/curated/details/en"]);
  fetch.mockClear().mockResolvedValueOnce(Response.json({ status: "unavailable" }, { status: 503 }));
  await expect(loadPreviewRestaurantDetails("en")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
  fetch.mockClear().mockResolvedValueOnce(Response.json({ code: "NOT_FOUND", message: "The requested resource was not found.", requestId: "test-request" }, { status: 404 }));
  await expect(loadPreviewRestaurantDetails("en")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
});

it("renders accessible reviewed photographs and replaces failed media with a text-only state", () => {
  render(<CuratedPreviewPage page={page} />);
  expect(screen.getByRole("heading", { name: "Test gallery" })).toBeTruthy();
  expect(screen.getByText(/Reviewed private staging content/)).toBeTruthy();
  const image = screen.getByRole("img", { name: "Test abstract swatch" });
  expect(image.getAttribute("src")).toBe(page.photos[0].src);
  expect(image.getAttribute("loading")).toBe("lazy");
  fireEvent.error(image);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Photo unavailable");
  expect(screen.getByText("Test abstract swatch")).toBeTruthy();
});

it("renders visible read-only visit details without contact forms, payment controls or invented phone information", () => {
  const { container } = render(<CuratedPreviewDetails details={details} />);
  expect(screen.getByText("Test-only address")).toBeTruthy();
  expect(screen.getByText("Test parking information")).toBeTruthy();
  expect(screen.getAllByText("09:00–17:00")).toHaveLength(7);
  expect(screen.getByText(/Bookings, messages and payments are disabled/)).toBeTruthy();
  expect(container.querySelector("form,input,button,a[href^='mailto:'],a[href^='tel:']")).toBeNull();
  expect(screen.queryByText(/Public phone/)).toBeNull();
});
