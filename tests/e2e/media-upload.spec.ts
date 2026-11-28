import { expect, test } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";

const png = makePng();

test("browser media upload stays private until authorized review", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: /Synthetic Marketing/ }).click();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Media Studio" }).click();
  const menuBefore = await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { items: Array<{ imageId: string | null }> };
  const replacedImageId = menuBefore.items.find((item) => item.imageId)?.imageId;
  expect(replacedImageId).toBeTruthy();
  const filename = `synthetic-local-${Date.now()}-${randomBytes(3).toString("hex")}.png`;
  await page.getByLabel("เลือกภาพจากอุปกรณ์").setInputFiles({ name: filename, mimeType: "image/png", buffer: png });
  await page.getByLabel("คำบรรยายภาษาไทย").fill("ภาพทดสอบสังเคราะห์ในระบบพัฒนา");
  await page.getByLabel("English alt text").fill("Synthetic development test image");
  await page.getByLabel("ผู้ถือสิทธิ์ · ถ้าทราบ").fill("Synthetic test fixture");
  await page.getByLabel("แทนที่ภาพที่มีตำแหน่งใช้งาน").selectOption(replacedImageId!);
  const createResponse = page.waitForResponse((response) => response.url().endsWith("/api/v1/admin/media/uploads") && response.request().method() === "POST");
  let failDerivativeOnce = true;
  await page.route("**/api/v1/admin/media/uploads/*/derivative", async (route) => {
    if (failDerivativeOnce) { failDerivativeOnce = false; await route.abort("failed"); }
    else await route.continue();
  });
  await page.getByRole("button", { name: "อัปโหลดและส่งตรวจ" }).click();
  const created = await (await createResponse).json() as { assetId: string };
  await expect(page.getByRole("alert")).toContainText("connection interrupted");
  await page.getByRole("button", { name: "ลองส่งรายการนี้อีกครั้ง" }).click();
  await page.unroute("**/api/v1/admin/media/uploads/*/derivative");

  await expect(page.getByRole("status")).toContainText("รอตรวจสิทธิ์และภาพแสดงผล");
  const pending = await page.request.get("/api/v1/admin/media").then((response) => response.json()) as {
    assets: Array<{ id: string; revision: number; rightsState: string; derivativeCount: number; publicDerivativeUrl: string | null }>;
  };
  const asset = pending.assets.find((item) => item.id === created.assetId);
  expect(asset).toMatchObject({ revision: 2, rightsState: "review", derivativeCount: 1, publicDerivativeUrl: null, replacementOfId: replacedImageId });
  expect((await page.request.get(`/api/v1/admin/media/${asset!.id}/preview`)).status()).toBe(200);
  const marketingCsrf = await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken);
  const deniedReview = await page.request.post(`/api/v1/admin/media/${asset!.id}/review`, {
    data: { expectedRevision: asset!.revision, decision: "approve-local" }, headers: { "Origin": new URL(page.url()).origin, "X-CSRF-Token": marketingCsrf },
  });
  expect(deniedReview.status()).toBe(403);
  const originalResponse = await page.request.get(`/media/private/originals/${asset!.id.slice("UPLOAD-".length)}/unlisted.jpg`);
  expect(originalResponse.status()).toBe(404);
  const unsupported = await adminPost(page, "/api/v1/admin/media/uploads", {
    filename: "vector.svg", source: { mime: "image/svg+xml", bytes: 100, sha256: "0".repeat(64), width: 1, height: 1 },
    derivative: { mime: "image/webp", bytes: 50, sha256: "1".repeat(64), width: 1, height: 1 }, altTh: "ภาพทดสอบ", altEn: "Test image",
  }, marketingCsrf);
  expect(unsupported.status()).toBe(415);
  const oversized = await adminPost(page, "/api/v1/admin/media/uploads", {
    filename: "oversized.png", source: { mime: "image/png", bytes: 10 * 1024 * 1024 + 1, sha256: "2".repeat(64), width: 1, height: 1 },
    derivative: { mime: "image/webp", bytes: 50, sha256: "3".repeat(64), width: 1, height: 1 }, altTh: "ภาพทดสอบ", altEn: "Test image",
  }, marketingCsrf);
  expect(oversized.status()).toBe(413);
  const oversizedMetadata = await adminPost(page, "/api/v1/admin/media/uploads", {
    filename: "x".repeat(300 * 1024), source: { mime: "image/png", bytes: 100, sha256: "4".repeat(64), width: 1, height: 1 },
    derivative: { mime: "image/webp", bytes: 50, sha256: "5".repeat(64), width: 1, height: 1 }, altTh: "ภาพทดสอบ", altEn: "Test image",
  }, marketingCsrf);
  expect(oversizedMetadata.status()).toBe(413);

  await page.getByRole("button", { name: "ออกจากบัญชี" }).click();
  await page.getByRole("button", { name: /Synthetic Manager/ }).click();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Media Studio" }).click();
  const csrfToken = await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken);
  const pageSlug = `media-replacement-${Date.now().toString(36)}`;
  const createPage = await adminPost(page, "/api/v1/admin/pages", {
    slug: pageSlug, kind: "page", locale: "en", title: "Synthetic media replacement page", description: "Synthetic local verification only.",
    blocks: [{ type: "image", assetId: replacedImageId!, alt: "Synthetic replacement placement" }],
  }, csrfToken);
  expect(createPage.status()).toBe(201);
  for (const action of ["review", "approve", "publish"]) {
    expect((await adminPost(page, `/api/v1/admin/pages/${pageSlug}/${action}`, { locale: "en", expectedRevision: 1 }, csrfToken)).status()).toBe(200);
  }
  const beforeReplacement = await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`).then((response) => response.json()) as { blocks: Array<{ type: string; assetId?: string }> };
  expect(beforeReplacement.blocks.some((block) => block.type === "image" && block.assetId === replacedImageId)).toBe(true);
  await page.getByRole("searchbox", { name: "ค้นหาภาพ แท็ก หรือที่มา" }).fill(asset!.id);
  await page.getByRole("button", { name: `เลือกภาพ ${asset!.id}` }).click();
  await page.getByRole("button", { name: "อนุมัติภาพสำหรับพัฒนาในเครื่อง" }).click();
  await expect(page.getByRole("status")).toContainText("การยอมรับจากเจ้าของร้านยังรออยู่");

  const approved = await page.request.get("/api/v1/admin/media").then((response) => response.json()) as {
    assets: Array<{ id: string; localDevelopmentApproved: boolean; publicDerivativeUrl: string | null }>;
  };
  const published = approved.assets.find((item) => item.id === asset!.id)!;
  expect(published.localDevelopmentApproved).toBe(true);
  expect(published.publicDerivativeUrl).toMatch(/^\/media\/private\/derivatives\//);
  const derivative = await page.request.get(published.publicDerivativeUrl!);
  expect(derivative.status()).toBe(200);
  expect(derivative.headers()["content-type"]).toContain("image/webp");
  const menuAfter = await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { items: Array<{ imageId: string | null }> };
  expect(menuAfter.items.some((item) => item.imageId === asset!.id)).toBe(true);
  const afterReplacement = await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`).then((response) => response.json()) as { blocks: Array<{ type: string; assetId?: string }> };
  expect(afterReplacement.blocks.some((block) => block.type === "image" && block.assetId === asset!.id)).toBe(true);
  expect((await page.request.get(`/media/assets/${asset!.id}`)).status()).toBe(200);

  await page.getByLabel("เลือกภาพจากอุปกรณ์").setInputFiles({ name: "duplicate-synthetic.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("คำบรรยายภาษาไทย").fill("ภาพทดสอบซ้ำ");
  await page.getByLabel("English alt text").fill("Duplicate test image");
  await page.getByRole("button", { name: "อัปโหลดและส่งตรวจ" }).click();
  await expect(page.getByRole("alert")).toContainText("already been uploaded");

  const cancelledFile = makePng();
  await page.getByLabel("เลือกภาพจากอุปกรณ์").setInputFiles({ name: `cancelled-${Date.now()}.png`, mimeType: "image/png", buffer: cancelledFile });
  await page.getByLabel("คำบรรยายภาษาไทย").fill("ภาพที่ยกเลิกในระบบพัฒนา");
  await page.getByLabel("English alt text").fill("Cancelled development upload");
  const cancelCreateResponse = page.waitForResponse((response) => response.url().endsWith("/api/v1/admin/media/uploads") && response.request().method() === "POST");
  await page.route("**/api/v1/admin/media/uploads/*/derivative", (route) => route.abort("failed"));
  await page.getByRole("button", { name: "อัปโหลดและส่งตรวจ" }).click();
  const cancelTarget = await (await cancelCreateResponse).json() as { uploadId: string; assetId: string };
  const cancelUploadId = cancelTarget.assetId;
  await expect(page.getByRole("alert")).toContainText("connection interrupted");
  let cancellationReachedApi = false;
  page.on("request", (request) => {
    if (request.url().endsWith(`/api/v1/admin/media/uploads/${cancelTarget.uploadId}/cancel`) && request.method() === "POST") cancellationReachedApi = true;
  });
  await page.getByRole("button", { name: "ยกเลิกไฟล์นี้" }).click();
  await page.unroute("**/api/v1/admin/media/uploads/*/derivative");
  await expect(page.getByRole("status")).toContainText("ยกเลิกรายการอัปโหลดแล้ว");
  expect(cancellationReachedApi).toBe(true);
  const afterCancel = await page.request.get("/api/v1/admin/media").then((response) => response.json()) as {
    assets: Array<{ id: string }>;
  };
  expect(afterCancel.assets.some((item) => item.id === cancelUploadId)).toBe(false);
  expect((await page.request.get(`/media/assets/${cancelUploadId}`)).status()).toBe(404);
});

async function adminPost(page: import("@playwright/test").Page, path: string, data: unknown, csrfToken: string) {
  return page.request.post(path, { data, headers: { Origin: new URL(page.url()).origin, "X-CSRF-Token": csrfToken } });
}

function makePng() {
  const chunk = (name: string, data: Buffer) => {
    const type = Buffer.from(name); const body = Buffer.concat([type, data]);
    const header = Buffer.alloc(4); header.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([header, body, checksum]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header.set([8, 6, 0, 0, 0], 8);
  const pixel = Buffer.concat([Buffer.from([0]), randomBytes(4)]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(pixel)), chunk("IEND", Buffer.alloc(0))]);
}

function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
