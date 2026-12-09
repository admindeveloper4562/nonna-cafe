import { afterEach, expect, it, vi } from "vitest";
import { stagingWebsiteReadCredentials } from "../../src/client/staging-website-credentials";
import { fetchPublicPage } from "../../src/client/public-api";

afterEach(() => vi.unstubAllGlobals());

function preview(hostname: string, marker: boolean, protocol = "https:", port = "") {
  vi.stubGlobal("location", { hostname, protocol, port });
  vi.stubGlobal("document", { querySelector: () => marker ? {} : null });
}

it("keeps the HTTP authentication context for allowlisted Preview homepage reads", async () => {
  preview("71fe1c62-nonna.admin-developer4562.workers.dev", true);
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(fetchPublicPage("home", "th-TH")).rejects.toMatchObject({ status: 404 });
  expect(fetcher).toHaveBeenCalledWith("/api/v1/public/pages/home?locale=th-TH",
    expect.objectContaining({ credentials: "same-origin", mode: "same-origin" }));
  preview("staging-nonna.admin-developer4562.workers.dev", true);
  expect(stagingWebsiteReadCredentials()).toBe("same-origin");
});

it("still omits credentials outside the marked HTTPS staging Preview", () => {
  preview("staging-nonna.admin-developer4562.workers.dev", false);
  expect(stagingWebsiteReadCredentials()).toBe("omit");
  preview("nonna.admin-developer4562.workers.dev", true);
  expect(stagingWebsiteReadCredentials()).toBe("omit");
  preview("staging-nonna.admin-developer4562.workers.dev", true, "http:");
  expect(stagingWebsiteReadCredentials()).toBe("omit");
  preview("staging-nonna.admin-developer4562.workers.dev", true, "https:", "8443");
  expect(stagingWebsiteReadCredentials()).toBe("omit");
});
