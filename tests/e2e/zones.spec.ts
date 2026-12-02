import { expect, test, type Page } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("manager configures a synthetic zone, tables and compatible pair with guarded revisions", async ({ page }) => {
  const prefix = `T${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await login(page, "dev-manager");
  const [initialLayout, initialReadiness] = await page.evaluate(async () => Promise.all([
    fetch("/api/v1/admin/zones").then((response) => response.json()),
    fetch("/api/v1/admin/configuration/readiness").then((response) => response.json()),
  ])) as [{ zones: Array<{ active: boolean; synthetic: boolean; tables: Array<{ synthetic: boolean }> }> }, {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  }];
  const hasActiveSyntheticTable = initialLayout.zones.some((zone) => zone.active && zone.synthetic && zone.tables.some((table) => table.synthetic));
  expect(initialReadiness.configuration.categories["zones-tables-dining"]).toEqual({
    status: hasActiveSyntheticTable ? "configured" : "missing", revision: null, lastVerifiedAt: null,
  });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Zones and Tables" }).click();
  await page.getByRole("heading", { level: 1, name: "โซนและผังโต๊ะ" }).waitFor();

  const createZone = page.locator(".admin-zone-create");
  await createZone.getByLabel("รหัสโซน").fill(prefix);
  await createZone.getByLabel("ชื่อภาษาไทย").fill("โซนสวนสังเคราะห์");
  await createZone.getByLabel("ชื่อภาษาอังกฤษ").fill("Synthetic Garden");
  await createZone.getByLabel("ขีดจำกัดความจุสำหรับการจอง").fill("8");
  await createZone.getByRole("button", { name: "เพิ่มโซนตัวอย่าง" }).click();
  const zoneCard = page.locator(".admin-zone-card").filter({ hasText: "Synthetic Garden" });
  await expect(zoneCard).toBeVisible();

  const addTables = zoneCard.locator(".admin-zone-table-create");
  for (const [number, x, y] of [[1, 25, 35], [2, 75, 35]] as const) {
    await addTables.getByLabel("หมายเลขโต๊ะ").fill(String(number));
    await addTables.getByLabel("ความจุ").fill("2");
    await addTables.getByLabel("ตำแหน่ง X (%)").fill(String(x));
    await addTables.getByLabel("ตำแหน่ง Y (%)").fill(String(y));
    await addTables.getByRole("button", { name: "เพิ่มโต๊ะ" }).click();
    const layoutResponse = await page.evaluate(async () => {
      const response = await fetch("/api/v1/admin/zones");
      return { status: response.status, body: await response.text() };
    });
    expect(layoutResponse.status, layoutResponse.body).toBe(200);
    await expect(zoneCard.getByText(`${prefix}-${number}`, { exact: true })).toBeVisible();
  }

  const zoneEditor = zoneCard.locator(".admin-zone-edit");
  const existingPrefix = zoneEditor.getByLabel("รหัส", { exact: true });
  await expect(existingPrefix).toHaveValue(prefix);
  await expect(existingPrefix).toBeEnabled();
  await expect(existingPrefix).not.toBeEditable();
  await zoneEditor.getByLabel("ชื่ออังกฤษ").fill("Synthetic Garden updated");
  await zoneEditor.getByRole("button", { name: "บันทึกโซน" }).click();
  await expect(zoneCard.locator("header")).toContainText("Synthetic Garden updated");

  const layout = await page.evaluate(async () => await (await fetch("/api/v1/admin/zones")).json()) as {
    zones: Array<{ id: string; prefix: string; nameEn: string; tables: Array<{ id: string; displayId: string; qrLocator: string; revision: number }> }>;
  };
  const configuredReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json()) as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  };
  expect(configuredReadiness.configuration.categories["zones-tables-dining"]).toEqual({ status: "configured", revision: null, lastVerifiedAt: null });
  expect(configuredReadiness.configuration.categories["qr-orders-service"]).toEqual({ status: "configured", revision: null, lastVerifiedAt: null });
  const zone = layout.zones.find((item) => item.prefix === prefix)!;
  expect(zone.nameEn).toBe("Synthetic Garden updated");
  const [first, second] = zone.tables;
  expect(first.qrLocator).toMatch(/^[a-f0-9]{48}$/);
  expect(second.qrLocator).not.toBe(first.qrLocator);
  const qrButton = zoneCard.getByRole("button", { name: `แสดง QR ${first.displayId}` });
  await qrButton.click();
  const qrPreview = page.locator(".admin-table-qr");
  await expect(qrPreview).toBeVisible();
  await expect(qrPreview.getByText("QR ทดสอบเท่านั้น · SYNTHETIC / NOT FOR PRODUCTION")).toBeVisible();
  const qrUrl = new URL(`/order/${first.qrLocator}`, page.url()).href;
  expect(await qrPreview.locator("code").textContent()).toBe(qrUrl);
  const dataUrl = await qrPreview.locator("img").getAttribute("src");
  expect(dataUrl).toMatch(/^data:image\/png;base64,/);
  const png = PNG.sync.read(Buffer.from(dataUrl!.split(",")[1]!, "base64"));
  expect(jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data).toBe(qrUrl);
  const [download] = await Promise.all([
    page.waitForEvent("download"), qrPreview.getByRole("link", { name: "ดาวน์โหลด PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`nonna-synthetic-table-${first.displayId}.png`);
  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printCalled = "true"; }; });
  await qrPreview.getByRole("button", { name: `พิมพ์ QR ${first.displayId}` }).click();
  await expect(page.locator("html")).toHaveAttribute("data-print-called", "true");
  await page.emulateMedia({ media: "print" });
  await expect(qrPreview).toHaveCSS("visibility", "visible");
  await expect(qrPreview.getByText("QR ทดสอบเท่านั้น · SYNTHETIC / NOT FOR PRODUCTION")).toHaveCSS("visibility", "visible");
  await expect(zoneCard).toHaveCSS("visibility", "hidden");
  await expect(qrPreview.locator(".admin-table-qr__actions")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: "screen" });
  const compatibilityForm = page.locator(".admin-compatibility form");
  await compatibilityForm.getByLabel("โต๊ะ", { exact: true }).fill(first.id);
  await compatibilityForm.getByLabel("โต๊ะที่ต่อกัน").fill(second.id);
  await compatibilityForm.getByRole("button", { name: "เพิ่มคู่โต๊ะ" }).click();
  await expect(page.getByText(`${prefix}-1 ↔ ${prefix}-2 · active`)).toBeVisible();

  const manager = await login(page, "dev-manager");
  const results = await page.evaluate(async ({ csrf, tableId, otherTableId }) => {
    const duplicate = await fetch("/api/v1/admin/table-compatibility", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ tableId, compatibleTableId: otherTableId }),
    });
    const edit = (expectedRevision: number, capacity: number) => fetch(`/api/v1/admin/tables/${tableId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision, capacity, layoutX: 25, layoutY: 35 }),
    });
    const firstEdit = await edit(1, 3);
    const staleEdit = await edit(1, 4);
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; qrLocator: string }> }> };
    const editedTable = layout.zones.flatMap((item) => item.tables).find((table) => table.id === tableId);
    return { duplicate: duplicate.status, firstEdit: firstEdit.status, staleEdit: staleEdit.status, locator: editedTable?.qrLocator };
  }, { csrf: manager.body.csrfToken!, tableId: first.id, otherTableId: second.id });
  expect(results).toEqual({ duplicate: 409, firstEdit: 200, staleEdit: 409, locator: first.qrLocator });

  // Exercise actual-table export with a mocked non-synthetic record, not real restaurant data.
  await page.route("**/api/v1/admin/zones", async (route) => {
    const response = await route.fetch();
    const mockedLayout = await response.json() as { zones: Array<{ tables: Array<{ id: string; synthetic: boolean }> }> };
    const mockedTable = mockedLayout.zones.flatMap((item) => item.tables).find((table) => table.id === first.id);
    if (mockedTable) mockedTable.synthetic = false;
    await route.fulfill({ response, json: mockedLayout });
  });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Zones and Tables" }).click();
  await zoneCard.getByRole("button", { name: `แสดง QR ${first.displayId}` }).click();
  const actualQr = page.locator(".admin-table-qr");
  await expect(actualQr).toBeVisible();
  await expect(actualQr.getByText("QR ทดสอบเท่านั้น · SYNTHETIC / NOT FOR PRODUCTION")).toHaveCount(0);
  const [actualDownload] = await Promise.all([
    page.waitForEvent("download"), actualQr.getByRole("link", { name: "ดาวน์โหลด PNG" }).click(),
  ]);
  expect(actualDownload.suggestedFilename()).toBe(`nonna-table-${first.displayId}.png`);
  await page.unroute("**/api/v1/admin/zones");

  const marketing = await login(page, "dev-marketing");
  expect(marketing.status).toBe(201);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/zones")).status)).toBe(403);
  await page.goto("/admin/");
  await expect(page.getByRole("button", { name: "Zones and Tables" })).toHaveCount(0);
});
