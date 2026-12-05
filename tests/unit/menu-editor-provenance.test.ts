import { afterEach, expect, it, vi } from "vitest";
import { createAdminMenuItem, getMenuEditorData, getProtectedAdminMenu } from "../../src/client/admin-api";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => vi.unstubAllGlobals());

it("falls back to local synthetic menu only after protected route 404", async () => {
  const paths: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    paths.push(path);
    if (path === "/api/v1/admin/protected/menu") return json({ code: "NOT_FOUND", message: "Unavailable" }, 404);
    if (path === "/api/v1/admin/menu") return json({ categories: [], items: [] });
    if (path === "/api/v1/admin/media") return json({ assets: [] });
    throw new Error(`Unexpected request: ${path}`);
  }));

  const result = await getMenuEditorData();
  expect(result.source).toBe("local_synthetic");
  expect(paths).toEqual([
    "/api/v1/admin/protected/menu", "/api/v1/admin/menu", "/api/v1/admin/media",
  ]);
});

it("does not fall back after protected authorization failures", async () => {
  const paths: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return json({ code: "FORBIDDEN", message: "Not permitted" }, 403);
  }));

  await expect(getMenuEditorData()).rejects.toMatchObject({ status: 403 });
  expect(paths).toEqual(["/api/v1/admin/protected/menu"]);
});

it("does not treat a malformed protected response as a local-mode signal", async () => {
  const paths: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return json({ categories: [], items: [] });
  }));

  await expect(getMenuEditorData()).rejects.toThrow();
  expect(paths).toEqual(["/api/v1/admin/protected/menu"]);
});

it("uses explicit actual provenance when the protected endpoint succeeds", async () => {
  const paths: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return json({ source: "protected_actual", categories: [], items: [], mediaAssets: [], publishedItems: [] });
  }));

  const result = await getMenuEditorData();
  expect(result.source).toBe("protected_actual");
  expect(paths).toEqual(["/api/v1/admin/protected/menu"]);
});

it("loads published actual menu choices through the authenticated protected menu API", async () => {
  const paths: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return json({ source: "protected_actual", categories: [], items: [], mediaAssets: [],
      publishedItems: [{ id: "actual-item", name: "ก๋วยเตี๋ยว", priceSatang: 12500, orderable: true }] });
  }));

  const result = await getProtectedAdminMenu();
  expect(result.publishedItems).toEqual([{ id: "actual-item", name: "ก๋วยเตี๋ยว", priceSatang: 12500, orderable: true }]);
  expect(paths).toEqual(["/api/v1/admin/protected/menu"]);
});

it("routes editor mutations to the protected menu API after actual provenance is selected", async () => {
  let path = "";
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    path = String(input);
    return json({ id: "item-1", revision: 1, state: "draft" }, 201);
  }));

  await createAdminMenuItem({}, "csrf-token", "protected_actual");
  expect(path).toBe("/api/v1/admin/protected/menu/items");
});
