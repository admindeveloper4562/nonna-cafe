import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test("local RBAC and menu revisions publish to the public menu without exposing drafts", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await expect(page).toHaveTitle("NONNA · Admin (local)");
  await expect(page.getByRole("heading", { name: "พื้นที่จัดการร้าน" })).toBeVisible();

  await page.getByRole("button", { name: /Synthetic Marketing/ }).click();
  await expect(page.getByRole("heading", { name: "วันนี้ในพื้นที่จัดการ" })).toBeVisible();
  const forbidden = await adminRequest(page, "/api/v1/admin/menu/items", "POST", {
    slug: "not-allowed",
    categoryId: "cat-thai-food",
    price: "10.00",
    available: true,
    soldOut: false,
    imageId: "FB-000035",
    translations: [
      { locale: "th-TH", name: "ต้องปฏิเสธ", description: "Synthetic only", allergenNote: null },
      { locale: "en", name: "Must be rejected", description: "Synthetic only", allergenNote: null },
    ],
  });
  expect(forbidden.status).toBe(403);
  expect((await adminRequest(page, "/api/v1/admin/menu/categories", "POST", { slug: "forbidden-category", sortOrder: 9, translations: [] })).status).toBe(403);

  await page.getByRole("button", { name: "ออกจากบัญชี" }).click();
  await expect(page.getByRole("button", { name: /Synthetic Owner/ })).toBeVisible();
  expect((await page.request.get("/api/v1/admin/menu")).status()).toBe(401);
  await page.getByRole("button", { name: /Synthetic Owner/ }).click();
  await expect(page.getByRole("heading", { name: "วันนี้ในพื้นที่จัดการ" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Digital Menu" }).click();
  await expect(page.getByRole("heading", { name: "เมนูดิจิทัล" })).toBeVisible();
  const categorySlug = `category-${Date.now().toString(36)}`;
  const categoryPanel = page.getByRole("region", { name: "จัดการหมวดหมู่เมนู" });
  await categoryPanel.getByRole("button", { name: "＋ เพิ่มหมวดหมู่" }).click();
  await categoryPanel.getByLabel("Slug", { exact: true }).fill(categorySlug);
  await categoryPanel.getByLabel("ลำดับที่เผยแพร่").fill("7");
  await categoryPanel.getByLabel("ชื่อหมวดหมู่").nth(0).fill("หมวดทดสอบ");
  await categoryPanel.getByLabel("คำอธิบาย").nth(0).fill("คำอธิบายสังเคราะห์");
  await categoryPanel.getByLabel("ชื่อหมวดหมู่").nth(1).fill("Test category one");
  await categoryPanel.getByLabel("คำอธิบาย").nth(1).fill("Synthetic category description");
  await expect(categoryPanel.getByLabel("คำอธิบาย").nth(1)).toHaveValue("Synthetic category description");
  const categoryCreateRequest = page.waitForRequest((request) => request.url().endsWith("/api/v1/admin/menu/categories") && request.method() === "POST");
  await categoryPanel.getByRole("button", { name: "บันทึกร่างหมวดหมู่" }).click();
  expect((await categoryCreateRequest).postDataJSON().translations).toContainEqual({ locale: "en", name: "Test category one", description: "Synthetic category description" });
  await expect(page.getByRole("status")).toContainText("ยังไม่เปลี่ยนหน้าเมนูสาธารณะ");
  const categoryBeforePublish = await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { categories: Array<{ slug: string; name: string }> };
  expect(categoryBeforePublish.categories.some((category) => category.slug === categorySlug)).toBe(false);
  const categoryDrafts = await page.request.get("/api/v1/admin/menu").then((response) => response.json()) as { categories: Array<{ slug: string; translations: Array<{ locale: string; description: string }> }> };
  expect(categoryDrafts.categories.find((item) => item.slug === categorySlug)?.translations.find((translation) => translation.locale === "en")?.description).toBe("Synthetic category description");
  const archiveWithItems = await adminRequest(page, "/api/v1/admin/menu/categories/cat-thai-food/archive", "POST", { expectedRevision: 1 }, (await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken)));
  expect(archiveWithItems.status).toBe(409);
  await categoryPanel.getByRole("button", { name: "ส่งตรวจทาน" }).click();
  await categoryPanel.getByRole("button", { name: "อนุมัติหมวดหมู่" }).click();
  await categoryPanel.getByRole("button", { name: "เผยแพร่หมวดหมู่ในเครื่อง" }).click();
  await expect(categoryPanel.getByRole("status")).toContainText("published");
  let publishedCategories = await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { categories: Array<{ slug: string; name: string; sortOrder: number }> };
  expect(publishedCategories.categories.find((category) => category.slug === categorySlug)).toMatchObject({ name: "Test category one", sortOrder: 7 });
  await categoryPanel.getByLabel("ชื่อหมวดหมู่").nth(1).fill("Test category two");
  await categoryPanel.getByLabel("ลำดับที่เผยแพร่").fill("0");
  await categoryPanel.getByRole("button", { name: "บันทึกร่างหมวดหมู่" }).click();
  await expect(categoryPanel.getByRole("status")).toContainText("บันทึกร่างหมวดหมู่แล้ว");
  publishedCategories = await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { categories: Array<{ slug: string; name: string; sortOrder: number }> };
  expect(publishedCategories.categories.find((category) => category.slug === categorySlug)).toMatchObject({ name: "Test category one", sortOrder: 7 });
  await categoryPanel.getByRole("button", { name: "ส่งตรวจทาน" }).click();
  await categoryPanel.getByRole("button", { name: "อนุมัติหมวดหมู่" }).click();
  await categoryPanel.getByRole("button", { name: "เผยแพร่หมวดหมู่ในเครื่อง" }).click();
  await expect(categoryPanel.getByRole("status")).toContainText("published");
  publishedCategories = await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { categories: Array<{ slug: string; name: string; sortOrder: number }> };
  expect(publishedCategories.categories.find((category) => category.slug === categorySlug)).toMatchObject({ name: "Test category two", sortOrder: 0 });
  const categoryList = await page.request.get("/api/v1/admin/menu").then((response) => response.json()) as { categories: Array<{ id: string; slug: string; revision: number }> };
  const category = categoryList.categories.find((item) => item.slug === categorySlug)!;
  expect((await adminRequest(page, `/api/v1/admin/menu/categories/${category.id}/publish`, "POST", { expectedRevision: 1 }, await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken))).status).toBe(409);
  const categoryHistory = await page.request.get(`/api/v1/admin/menu/categories/${category.id}/revisions`).then((response) => response.json()) as { revisions: Array<{ revision: number; state: string }> };
  expect(categoryHistory.revisions.some((revision) => revision.revision === 2 && revision.state === "published")).toBe(true);
  page.once("dialog", (dialog) => void dialog.accept());
  await categoryPanel.getByRole("button", { name: "เก็บเข้าคลัง", exact: true }).click();
  await expect(categoryPanel.getByRole("status")).toContainText("archived");
  await expect.poll(async () => (await page.request.get("/api/v1/public/menu?locale=en").then((response) => response.json()) as { categories: Array<{ slug: string }> }).categories.some((item) => item.slug === categorySlug)).toBe(false);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Digital Menu" }).click();
  await expect(page.getByRole("heading", { name: "เมนูดิจิทัล" })).toBeVisible();

  const suffix = Date.now().toString(36);
  await page.getByRole("button", { name: "＋ เพิ่มรายการตัวอย่าง" }).click();
  await page.getByLabel("Slug สำหรับระบบ").fill(`workflow-${suffix}`);
  await page.locator(".admin-editor-panel").getByLabel("หมวดหมู่").selectOption("cat-thai-food");
  await page.getByLabel("ราคา THB · ไม่เกิน 2 ตำแหน่ง").fill("100.25");
  await page.getByLabel("ภาพที่อนุมัติสำหรับพัฒนา").selectOption("FB-000035");
  await page.getByLabel("ชื่อรายการ").nth(0).fill("รายการทดสอบในเครื่อง");
  await page.getByLabel("คำอธิบาย · ใช้เฉพาะข้อมูลที่ยืนยันแล้ว").nth(0).fill("ข้อมูลสังเคราะห์");
  await page.getByLabel("ชื่อรายการ").nth(1).fill("Local workflow sample");
  await page.getByLabel("คำอธิบาย · ใช้เฉพาะข้อมูลที่ยืนยันแล้ว").nth(1).fill("Synthetic development entry");
  await page.getByRole("button", { name: "＋ เพิ่มตัวเลือก" }).click();
  await page.getByLabel("รหัสตัวเลือก").fill("synthetic-add-on");
  await page.getByLabel("ชื่อภาษาไทย").fill("เพิ่มท็อปปิงจำลอง");
  await page.getByLabel("English label").fill("Synthetic topping");
  await page.getByLabel("ราคาเพิ่ม THB").fill("15.25");
  await page.getByRole("button", { name: "บันทึกเป็นร่าง" }).click();
  await expect(page.getByText("บันทึกร่างแล้ว รายการนี้ยังไม่ปรากฏในเมนูสาธารณะ", { exact: true })).toBeVisible();
  expect((await publicMenuItems(page)).some((item) => item.slug === `workflow-${suffix}`)).toBe(false);

  await page.getByRole("button", { name: "ส่งตรวจทาน" }).click();
  await page.getByRole("button", { name: "อนุมัติ revision" }).click();
  await page.getByRole("button", { name: "เผยแพร่ในเครื่อง" }).click();
  await expect.poll(async () => (await publicMenuItems(page)).find((item) => item.slug === `workflow-${suffix}`)?.priceSatang).toBe(10025);
  await expect.poll(async () => (await publicMenuItems(page)).find((item) => item.slug === `workflow-${suffix}`)?.optionChoices).toEqual([
    { id: "synthetic-add-on", name: "Synthetic topping", addPriceSatang: 1525 },
  ]);

  await page.getByLabel("ราคา THB · ไม่เกิน 2 ตำแหน่ง").fill("234.50");
  await page.getByRole("button", { name: "บันทึกเป็นร่าง" }).click();
  await expect.poll(async () => (await publicMenuItems(page)).find((item) => item.slug === `workflow-${suffix}`)?.priceSatang).toBe(10025);
  await page.getByRole("button", { name: "ส่งตรวจทาน" }).click();
  await page.getByRole("button", { name: "อนุมัติ revision" }).click();
  await page.getByRole("button", { name: "เผยแพร่ในเครื่อง" }).click();
  await expect.poll(async () => (await publicMenuItems(page)).find((item) => item.slug === `workflow-${suffix}`)?.priceSatang).toBe(23450);

  const current = await page.evaluate(async (itemSlug) => {
    const response = await fetch(`/api/v1/admin/menu?q=${encodeURIComponent(itemSlug)}`);
    const data = await response.json() as { items: Array<{ id: string; slug: string; revision: number; publishedRevision: number }> };
    return data.items.find((item) => item.slug === itemSlug) ?? null;
  }, `workflow-${suffix}`);
  expect(current).not.toBeNull();
  const csrf = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/session");
    return (await response.json() as { csrfToken: string }).csrfToken;
  });
  const stale = await adminRequest(page, `/api/v1/admin/menu/items/${current!.id}/publish`, "POST", { expectedRevision: 1 }, csrf);
  expect(stale.status).toBe(409);

  const revisions = await page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/admin/menu/items/${id}/revisions`);
    return await response.json() as { revisions: Array<{ revision: number; state: string }> };
  }, current!.id);
  const firstPublishedRevision = revisions.revisions.find((revision) => revision.revision === 1 && revision.state === "published")?.revision;
  expect(firstPublishedRevision).toBe(1);
  const rollback = await adminRequest(page, `/api/v1/admin/menu/items/${current!.id}/rollback`, "POST", {
    expectedRevision: current!.publishedRevision,
    targetRevision: firstPublishedRevision,
  }, csrf);
  expect(rollback.status).toBe(200);
  await expect.poll(async () => (await publicMenuItems(page)).find((item) => item.slug === `workflow-${suffix}`)?.priceSatang).toBe(10025);

  const archived = await adminRequest(page, `/api/v1/admin/menu/items/${current!.id}/archive`, "POST", {
    expectedRevision: current!.publishedRevision + 1,
  }, csrf);
  expect(archived.status).toBe(200);
  await expect.poll(async () => (await publicMenuItems(page)).some((item) => item.slug === `workflow-${suffix}`)).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Website" }).click();
  await expect(page.getByRole("heading", { name: "Website & media" })).toBeVisible();
  await page.getByRole("button", { name: "เปิด Page CMS" }).click();
  await expect(page.getByRole("heading", { name: "Pages · ระบบจัดการเนื้อหา" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Translations" }).click();
  await expect(page.getByRole("heading", { name: "Translations · EN" })).toBeVisible();
  await expect(page.getByLabel("ภาษาเนื้อหา")).toHaveValue("en");
  await expect(page.getByText(/ต้นฉบับภาษาไทย/)).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Pages" }).click();
  await expect(page.getByRole("heading", { name: "Pages · ระบบจัดการเนื้อหา" })).toBeVisible();
  await page.getByRole("button", { name: "＋ สร้างหน้า" }).click();
  await page.getByLabel("Slug").fill(`cms-ui-${suffix}`);
  await page.getByRole("textbox", { name: "หัวเรื่อง" }).fill("Synthetic UI page");
  await page.getByRole("button", { name: "เพิ่มบล็อก" }).click();
  await page.getByLabel("ข้อความย่อหน้า").fill("Content entered through the local CMS.");
  await page.getByLabel("ชนิดบล็อกใหม่").selectOption("menu-highlights");
  await page.getByRole("button", { name: "เพิ่มบล็อก" }).click();
  const highlightedItems = page.getByLabel("เมนูที่เผยแพร่แล้ว · เลือกได้หลายรายการ");
  await expect(highlightedItems.locator('option[value="item-sample-recommended"]')).toBeAttached();
  await highlightedItems.selectOption("item-sample-recommended");
  const createUiResponse = page.waitForResponse((response) => response.url().endsWith("/api/v1/admin/pages") && response.request().method() === "POST");
  const reloadUiResponse = page.waitForResponse((response) => response.url().endsWith("/api/v1/admin/pages") && response.request().method() === "GET");
  await page.getByRole("button", { name: "บันทึกร่าง" }).click();
  const createUiResult = await createUiResponse;
  expect(createUiResult.status(), await createUiResult.text()).toBe(201);
  const reloadResult = await reloadUiResponse;
  expect(reloadResult.status(), await reloadResult.text()).toBe(200);
  await expect(page.getByRole("status")).toContainText("ยังไม่แสดงต่อสาธารณะ");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Translations" }).click();
  await expect(page.locator(".admin-translation-summary")).toContainText(`cms-ui-${suffix}`);
  expect((await page.request.get(`/api/v1/public/pages/cms-ui-${suffix}?locale=th-TH`)).status()).toBe(404);

  const pageSlug = `cms-${suffix}`;
  const initialBlocks = [
    { type: "heading", level: 2, text: "Synthetic story" },
    { type: "paragraph", text: "Draft copy for a local CMS workflow." },
    { type: "image", assetId: "FB-000035", alt: "Approved-for-development photo" },
    { type: "cta", label: "View menu", href: "/menu" },
  ];
  const createdPage = await adminRequest(page, "/api/v1/admin/pages", "POST", {
    slug: pageSlug, kind: "page", locale: "en", title: "First synthetic title", description: "Local test only.", blocks: initialBlocks,
  }, csrf);
  expect(createdPage.status).toBe(201);
  expect((await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`)).status()).toBe(404);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/review`, "POST", { locale: "en", expectedRevision: 1 }, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/approve`, "POST", { locale: "en", expectedRevision: 1 }, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/publish`, "POST", { locale: "en", expectedRevision: 1 }, csrf)).status).toBe(200);
  const initialPublicPage = await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`);
  expect(await initialPublicPage.json()).toMatchObject({ title: "First synthetic title", revision: 1, synthetic: true });
  const createdThaiPage = await adminRequest(page, "/api/v1/admin/pages", "POST", {
    slug: pageSlug, kind: "page", locale: "th-TH", title: "หน้าสังเคราะห์", description: "สำหรับทดสอบเท่านั้น.",
    blocks: [{ type: "paragraph", text: "เนื้อหาภาษาไทยสำหรับทดสอบ." }],
  }, csrf);
  expect(createdThaiPage.status).toBe(201);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/review`, "POST", { locale: "th-TH", expectedRevision: 1 }, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/approve`, "POST", { locale: "th-TH", expectedRevision: 1 }, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/publish`, "POST", { locale: "th-TH", expectedRevision: 1 }, csrf)).status).toBe(200);

  const updatedBlocks = [{ type: "paragraph", text: "Updated safely as plain text; no HTML execution." }];
  const updatePayload = { locale: "en", expectedRevision: 1, title: "Updated synthetic title", description: "Still local-only.", blocks: updatedBlocks };
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}`, "PATCH", updatePayload, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}`, "PATCH", updatePayload, csrf)).status).toBe(409);
  expect((await (await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`)).json()).title).toBe("First synthetic title");
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Translations" }).click();
  const publishedEnglishCount = await page.evaluate(async () => {
    const { pages } = await (await fetch("/api/v1/admin/pages")).json() as { pages: Array<{ slug: string; locale: string; publishedRevision: number | null }> };
    const english = new Map(pages.filter((record) => record.locale === "en").map((record) => [record.slug, record]));
    return pages.filter((record) => {
      const englishPage = english.get(record.slug);
      return record.locale === "th-TH" && englishPage !== undefined && englishPage.publishedRevision !== null;
    }).length;
  });
  const translationSummary = page.locator(".admin-translation-summary");
  await expect(translationSummary).toContainText(`เผยแพร่ภาษาอังกฤษ ${publishedEnglishCount} หน้า`);
  await expect(translationSummary).toContainText(`ร่างปรับปรุงภาษาอังกฤษ · ฉบับที่เผยแพร่ก่อนหน้ายังแสดงอยู่: ${pageSlug} (draft)`);
  expect(await page.evaluate(async (slug) => (await fetch(`/api/v1/admin/pages/${slug}/revisions?locale=en`)).status, pageSlug)).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/review`, "POST", { locale: "en", expectedRevision: 2 }, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/approve`, "POST", { locale: "en", expectedRevision: 2 }, csrf)).status).toBe(200);
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/publish`, "POST", { locale: "en", expectedRevision: 2 }, csrf)).status).toBe(200);
  expect((await (await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`)).json()).title).toBe("Updated synthetic title");
  expect((await adminRequest(page, `/api/v1/admin/pages/${pageSlug}/rollback`, "POST", { locale: "en", expectedRevision: 2, targetRevision: 1 }, csrf)).status).toBe(200);
  expect((await (await page.request.get(`/api/v1/public/pages/${pageSlug}?locale=en`)).json()).title).toBe("First synthetic title");
  await page.goto(`/en/${pageSlug}`);
  await expect(page.getByRole("heading", { name: "First synthetic title" })).toBeVisible();
  await expect(page.getByText("Draft copy for a local CMS workflow.")).toBeVisible();
  await expect(page).toHaveTitle("First synthetic title · NONNA");
  await page.reload();
  await expect(page.getByRole("heading", { name: "First synthetic title" })).toBeVisible();

  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "วันนี้ในพื้นที่จัดการ" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Media Studio" }).click();
  await expect(page.getByRole("heading", { name: "Media Studio" })).toBeVisible();
  const mediaBefore = await page.request.get("/api/v1/admin/media");
  const initialMedia = ((await mediaBefore.json()) as { assets: Array<{ id: string; revision: number }> }).assets.find((asset) => asset.id === "FB-000071");
  expect(initialMedia).toBeDefined();
  await page.getByRole("searchbox", { name: "ค้นหาภาพ แท็ก หรือที่มา" }).fill("FB-000071");
  await page.getByRole("button", { name: "เลือกภาพ FB-000071" }).click();
  await page.getByLabel("ภาษา alt text").selectOption("en");
  await page.getByLabel("คำบรรยายภาพ").fill("Synthetic bilingual media metadata check.");
  await page.getByRole("slider", { name: /แนวนอน/ }).fill("0.6");
  await page.getByRole("slider", { name: /แนวตั้ง/ }).fill("0.4");
  await page.getByRole("button", { name: "บันทึกคำบรรยายและจุดโฟกัส" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึกข้อมูล FB-000071 แล้ว");
  const mediaList = await page.request.get("/api/v1/admin/media");
  const mediaData = await mediaList.json() as { assets: Array<{ id: string; revision: number; altEn: string; focalPoint: { x: number; y: number }; derivativeCount: number }> };
  const selectedMedia = mediaData.assets.find((asset) => asset.id === "FB-000071");
  expect(selectedMedia).toMatchObject({
    revision: initialMedia!.revision + 1,
    altEn: "Synthetic bilingual media metadata check.",
    focalPoint: { x: 0.6, y: 0.4 },
  });
  expect(selectedMedia?.derivativeCount).toBeGreaterThan(0);
  const staleMediaEdit = await adminRequest(page, "/api/v1/admin/media/FB-000071", "PATCH", {
    locale: "en", alt: "Must be rejected", focalX: 0.5, focalY: 0.5, expectedRevision: initialMedia!.revision,
  }, csrf);
  expect(staleMediaEdit.status).toBe(409);
  const afterStaleMediaEdit = await page.request.get("/api/v1/admin/media");
  expect(((await afterStaleMediaEdit.json()) as { assets: Array<{ id: string; revision: number; altEn: string; focalPoint: { x: number; y: number } }> }).assets.find((asset) => asset.id === "FB-000071")).toMatchObject({
    revision: initialMedia!.revision + 1,
    altEn: "Synthetic bilingual media metadata check.",
    focalPoint: { x: 0.6, y: 0.4 },
  });

  const derivativePath = "/media/v0.1.0/NONNA-FB-000071/desktop/07-NONNA-FB-000071-480w.webp";
  const derivative = await page.request.get(derivativePath);
  // The isolated test bucket has no private archive; browser-uploaded derivative delivery is tested separately.
  expect(derivative.status()).toBe(404);
  const privateOriginal = await page.request.get("/media/02-ORIGINALS/FACEBOOK/NONNA-FB-000071.jpg");
  expect(privateOriginal.status()).toBe(404);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "เก็บเข้าคลังแบบไม่ลบไฟล์" }).click();
  await expect(page.getByRole("status")).toContainText("FB-000071 ถูกเก็บเข้าคลังแล้ว");
  const publicAfterArchive = await page.request.get("/api/v1/public/menu?locale=en");
  expect(publicAfterArchive.status()).toBe(200);
  const visibleAssets = await page.request.get("/api/v1/admin/media");
  expect(((await visibleAssets.json()) as { assets: Array<{ id: string }> }).assets.some((asset) => asset.id === "FB-000071")).toBe(false);
  expect((await page.request.get(derivativePath)).status()).toBe(404);
  await page.getByLabel("แสดงภาพที่เก็บเข้าคลัง").check();
  await page.getByRole("button", { name: "เลือกภาพ FB-000071" }).click();
  await page.getByRole("button", { name: "กู้คืนจากคลัง" }).click();
  await expect(page.getByRole("status")).toContainText("FB-000071 กลับมาอยู่ในคลังแล้ว");
  expect(((await (await page.request.get("/api/v1/admin/media")).json()) as { assets: Array<{ id: string }> }).assets.some((asset) => asset.id === "FB-000071")).toBe(true);
  expect((await page.request.get(derivativePath)).status()).toBe(404);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, html, failureSummary }) => ({ target, html, failureSummary })) }))).toEqual([]);
});

async function adminRequest(page: Page, path: string, method: string, body: unknown, csrf?: string) {
  return page.evaluate(async ({ path, method, body, csrf }) => {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", ...(csrf ? { "X-CSRF-Token": csrf } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, json: await response.json().catch(() => null) };
  }, { path, method, body, csrf });
}

async function publicMenuItems(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/v1/public/menu?locale=en");
    const data = await response.json() as { items: Array<{ slug: string; priceSatang: number; optionChoices: Array<{ id: string; name: string; addPriceSatang: number }> }> };
    return data.items;
  });
}
