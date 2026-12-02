import { expect, test, type Page } from "@playwright/test";
import { publishSyntheticTransferPolicy } from "./helpers/payment-policy";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    if (!response.ok) throw new Error(`Synthetic login failed: ${response.status}`);
    return await response.json() as { csrfToken: string };
  }, userId);
}

test("receptionist uploads private transfer evidence and manager reviews then verifies payment in the staff UI", async ({ page }) => {
  await page.goto("/staff/");
  await publishSyntheticTransferPolicy(page);
  const setup = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string, key?: string) => {
      const headers: Record<string, string> = { Accept: "application/json", Origin: location.origin };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (key) headers["Idempotency-Key"] = key;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      const payload = await response.json().catch(() => ({})) as Json;
      if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(payload)}`);
      return payload;
    };
    const manager = await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" });
    const csrf = String(manager.csrfToken);
    const prefix = `UIE${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "พื้นที่หลักฐาน UI จำลอง", nameEn: "Synthetic evidence UI", capacity: 2,
    }, csrf) as Json;
    const table = await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50,
    }, csrf) as Json;
    const session = await call("/api/v1/staff/dining-sessions", "POST", { partySize: 1, tableIds: [table.id] }, csrf) as Json;
    await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST");
    await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID());
    const cook = await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" });
    const queue = await call("/api/v1/staff/kitchen/orders") as { items: Json[] };
    const item = queue.items.find((candidate) => candidate.tableDisplay === `${prefix}-1` && candidate.itemName === "ตัวอย่างจานอาหารไทย");
    if (!item) throw new Error("Synthetic food order was not available for billing.");
    await call(`/api/v1/staff/kitchen/items/${String(item.id)}/transition`, "POST", {
      expectedRevision: item.revision, action: "accept",
    }, String(cook.csrfToken));
    const managerForBill = await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" });
    const bill = await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, String(managerForBill.csrfToken), crypto.randomUUID()) as Json;
    const quote = await call(`/api/v1/staff/billing/${String(bill.billId)}`) as { portions: Json[] };
    const portion = quote.portions[0];
    if (!portion || typeof portion.amountSatang !== "number") throw new Error("Synthetic bill has no payable portion.");
    const transactionReference = `SYNTH-UI-${crypto.randomUUID()}`;
    const payment = await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portion.amountSatang, transactionReference,
    }, String(managerForBill.csrfToken), crypto.randomUUID()) as Json;
    return {
      tableDisplay: `${prefix}-1`, billId: String(bill.billId), billReference: String(bill.reference), paymentId: String(payment.paymentId), transactionReference,
      amountBaht: (portion.amountSatang / 100).toFixed(2),
    };
  });

  await login(page, "dev-staff");
  await page.reload();
  await page.getByRole("button", { name: "ใบแจ้งยอด" }).click();
  const staffBill = page.locator(".staff-billing__session").filter({ hasText: setup.tableDisplay });
  await expect(staffBill).toBeVisible();
  await staffBill.click();
  const staffPayment = page.locator(".staff-billing__payment");
  await expect(staffPayment).toHaveCount(1);
  await expect(staffPayment).toContainText("รอตรวจสอบ");
  await expect(staffPayment).not.toContainText(setup.transactionReference);
  await staffPayment.locator("input[type=file]").setInputFiles({
    name: "synthetic-transfer-slip.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/A0cAAAAASUVORK5CYII=", "base64"),
  });
  await expect(staffPayment.locator(".staff-billing__evidence")).toContainText("รอตรวจสอบ");
  await expect(staffPayment.getByRole("link", { name: "เปิดภาพสำหรับผู้ตรวจสอบ" })).toHaveCount(0);
  await expect(staffPayment.getByRole("button", { name: "รับหลักฐาน" })).toHaveCount(0);

  await login(page, "dev-manager");
  await page.reload();
  await page.getByRole("button", { name: "ใบแจ้งยอด" }).click();
  const managerBill = page.locator(".staff-billing__session").filter({ hasText: setup.tableDisplay });
  await expect(managerBill).toBeVisible();
  await managerBill.click();
  const managerPayment = page.locator(".staff-billing__payment").filter({ hasText: setup.transactionReference });
  const evidence = managerPayment.locator(".staff-billing__evidence");
  await expect(evidence).toContainText("รอตรวจสอบ");
  await expect(evidence.getByRole("link", { name: "เปิดภาพสำหรับผู้ตรวจสอบ" })).toBeVisible();
  await expect(evidence.locator("img")).toBeVisible();
  await evidence.getByRole("button", { name: "รับหลักฐาน" }).click();
  await expect(evidence).toContainText("รับหลักฐานแล้ว");

  page.on("dialog", (dialog) => {
    const promptText = dialog.message().includes("ทิปที่รับ") ? "0.00" : setup.amountBaht;
    void dialog.accept(promptText);
  });
  await managerPayment.getByRole("button", { name: "ตรวจและยืนยัน" }).click();
  await expect(managerPayment).toContainText("ยืนยันแล้ว");
  await expect(page.getByRole("heading", { name: "ชำระครบ" })).toBeVisible();
  const printReceipt = managerPayment.getByRole("button", { name: /พิมพ์ใบเสร็จ REC-/ });
  await expect(printReceipt).toBeVisible();
  await printReceipt.click();
  await page.emulateMedia({ media: "print" });
  const printDocument = page.locator(".staff-billing__print-document");
  await expect(printDocument).toBeVisible();
  const printLayout = await printDocument.evaluate((element) => {
    const line = element.querySelector<HTMLElement>(".staff-billing__print-line");
    const billing = element.closest<HTMLElement>(".staff-billing");
    return {
      documentPosition: getComputedStyle(element).position,
      lineBreakInside: line ? getComputedStyle(line).breakInside : null,
      appHeaderDisplay: getComputedStyle(document.querySelector(".staff-topbar")!).display,
      billingPadding: getComputedStyle(billing!).padding,
    };
  });
  expect(printLayout).toEqual({ documentPosition: "static", lineBreakInside: "avoid", appHeaderDisplay: "none", billingPadding: "0px" });
  await printDocument.evaluate((element) => {
    const sample = element.querySelector<HTMLElement>(".staff-billing__print-line");
    if (!sample) throw new Error("Receipt print layout did not include a line item.");
    const totals = element.querySelector("dl");
    for (let index = 0; index < 120; index += 1) {
      const clone = sample.cloneNode(true) as HTMLElement;
      clone.querySelector("span")!.textContent = `Synthetic receipt line ${index} ${"long item name ".repeat(8)}`;
      element.insertBefore(clone, totals);
    }
  });
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pageCount = (Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
  expect(pageCount).toBeGreaterThan(1);
  await page.emulateMedia({ media: "screen" });

  await page.goto("/admin/");
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "การแจ้งเตือน" }).click();
  const paymentOutbox = page.getByRole("region", { name: "คิวแจ้งเตือนการชำระเงิน" });
  await expect(paymentOutbox).toBeVisible();
  const verifiedNotification = paymentOutbox.locator("[data-rms-notification-id]")
    .filter({ hasText: setup.billReference }).filter({ hasText: "payment_verified" });
  await expect(verifiedNotification).toContainText("pending");
  await expect(paymentOutbox).not.toContainText(setup.transactionReference);
  await verifiedNotification.getByRole("button", { name: "จำลองส่งสำเร็จ" }).click();
  await expect(verifiedNotification).toContainText("delivered");
  await expect(paymentOutbox.getByRole("status")).toContainText("บันทึกผลส่งสังเคราะห์แล้ว");
  const afterNotification = await page.evaluate(async (billId) => {
    const response = await fetch(`/api/v1/staff/billing/${billId}`);
    return { status: response.status, body: await response.json() as { bill: { status: string } } };
  }, setup.billId);
  expect(afterNotification).toMatchObject({ status: 200, body: { bill: { status: "settled" } } });

  await login(page, "dev-staff");
  await page.goto("/admin/");
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "การแจ้งเตือน" }).click();
  await expect(page.getByRole("heading", { name: "คิวแจ้งเตือนการชำระเงิน" })).toHaveCount(0);
});
