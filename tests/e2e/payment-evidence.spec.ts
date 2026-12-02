import { expect, test } from "@playwright/test";
import { publishSyntheticTransferPolicy } from "./helpers/payment-policy";

test("synthetic transfer evidence stays private and retention deletion is owner- and time-gated", async ({ page }) => {
  await page.goto("/staff/");
  await publishSyntheticTransferPolicy(page);
  const result = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string, key?: string) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (key) headers["Idempotency-Key"] = key;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const requireStatus = (response: { status: number; body: Json }, expected: number, label: string) => {
      if (response.status !== expected) throw new Error(`${label}: expected ${expected}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };
    const anonymous = await call("/api/v1/staff/payment-evidence/not-a-real-id/file");
    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    let csrf = String(manager.csrfToken);
    const prefix = `E${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "พื้นที่หลักฐานจำลอง", nameEn: "Synthetic evidence zone", capacity: 2,
    }, csrf), 201, "create zone");
    const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create table");
    const session = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", { partySize: 1, tableIds: [table.id] }, csrf), 201, "seat synthetic guest");
    requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve occupied table QR");
    requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit order");
    const foodCook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "food cook login");
    const queue = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
    const foodItem = ((queue.items as Json[]).find((item) => item.tableDisplay === `${prefix}-1`
      && item.itemName === "ตัวอย่างจานอาหารไทย") ?? {}) as Json;
    requireStatus(await call(`/api/v1/staff/kitchen/items/${String(foodItem.id)}/transition`, "POST", {
      expectedRevision: foodItem.revision, action: "accept",
    }, String(foodCook.csrfToken)), 200, "accept food item before billing");
    const managerForBill = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager re-login for bill");
    csrf = String(managerForBill.csrfToken);
    const bill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, crypto.randomUUID()), 201, "request bill");
    const quote = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read bill before transfer");
    const quotedPortion = ((quote.portions as Json[])[0] ?? {}) as Json;
    const amountSatang = Number(quotedPortion.amountSatang);
    const payment = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: amountSatang, transactionReference: `SYNTH-${crypto.randomUUID()}`,
    }, csrf, crypto.randomUUID()), 201, "submit synthetic transfer");
    const managerCannotUpload = await upload(String(payment.paymentId), png(), csrf, crypto.randomUUID());
    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const cookUpload = await upload(String(payment.paymentId), png(), String(cook.csrfToken), crypto.randomUUID());
    const cookList = await call(`/api/v1/staff/billing/${String(bill.billId)}/evidence`);
    const receptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
    csrf = String(receptionist.csrfToken);
    const uploadKey = crypto.randomUUID();
    const uploadResponse = await upload(String(payment.paymentId), png(), csrf, uploadKey);
    const uploaded = requireStatus(uploadResponse, 201, "upload evidence");
    const replay = await upload(String(payment.paymentId), png(), csrf, uploadKey);
    const evidence = (uploaded.evidence ?? {}) as Json;
    const evidenceId = String(evidence.id);
    const managerAgain = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager re-login");
    csrf = String(managerAgain.csrfToken);
    const metadata = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/evidence`), 200, "review evidence metadata");
    const evidenceFile = await fetch(`/api/v1/staff/payment-evidence/${evidenceId}/file`);
    const publicFile = await fetch(`/media/private/payment-evidence/v1/${evidenceId}/slip.png`);
    const reviewed = await call(`/api/v1/staff/payment-evidence/${evidenceId}/review`, "POST", {
      expectedRevision: evidence.revision, decision: "accepted",
    }, csrf);
    const staleReview = await call(`/api/v1/staff/payment-evidence/${evidenceId}/review`, "POST", {
      expectedRevision: evidence.revision, decision: "rejected", reason: "duplicate",
    }, csrf);
    const detail = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read bill");
    const portion = ((detail.portions as Json[])[0] ?? {}) as Json;
    const verified = await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portion.id, amountSatang, tipSatang: 0, receivedAmountSatang: amountSatang,
    }, csrf);
    const finalMetadata = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/evidence`), 200, "read retention metadata");
    const owner = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-owner" }), 201, "owner login");
    const currentEvidence = ((finalMetadata.evidence as Json[])[0] ?? {}) as Json;
    const tooEarly = await call(`/api/v1/staff/payment-evidence/${evidenceId}/dispose`, "POST", {
      expectedRevision: Number(currentEvidence.revision), reason: "retention_period_complete",
    }, String(owner.csrfToken));
    const hold = await call(`/api/v1/staff/payment-evidence/${evidenceId}/holds`, "POST", {
      reasonCode: "legal_review",
    }, String(owner.csrfToken), crypto.randomUUID());
    const heldDispose = await call(`/api/v1/staff/payment-evidence/${evidenceId}/dispose`, "POST", {
      expectedRevision: Number(currentEvidence.revision),
      reason: "retention_period_complete",
    }, String(owner.csrfToken));
    const heldPrivacy = requireStatus(await call("/api/v1/admin/privacy/requests", "POST", {
      idempotencyKey: crypto.randomUUID(), requestType: "access", recordType: "payment_evidence", targetId: evidenceId,
    }, String(owner.csrfToken)), 201, "create synthetic evidence access request");
    const heldPrivacyId = String(heldPrivacy.id);
    requireStatus(await call(`/api/v1/admin/privacy/requests/${heldPrivacyId}/verify`, "POST", {
      expectedRevision: 1, result: "verified", method: "existing_channel",
    }, String(owner.csrfToken)), 200, "verify evidence requester");
    const heldApproval = await call(`/api/v1/admin/privacy/requests/${heldPrivacyId}/resolve`, "POST", {
      expectedRevision: 2, decision: "approve",
    }, String(owner.csrfToken));
    const heldQueue = await call("/api/v1/admin/privacy");
    const heldDecision = ((heldQueue.body.requests as Json[] | undefined) ?? []).find((request) => request.id === heldPrivacyId) ?? {};
    requireStatus(await call(`/api/v1/staff/payment-evidence/${evidenceId}/holds/${String(hold.body.id)}/release`, "POST", {
      expectedRevision: 1,
    }, String(owner.csrfToken)), 200, "release test hold after blocked request");
    const accessRequest = requireStatus(await call("/api/v1/admin/privacy/requests", "POST", {
      idempotencyKey: crypto.randomUUID(), requestType: "access", recordType: "payment_evidence", targetId: evidenceId,
    }, String(owner.csrfToken)), 201, "create unheld evidence access request");
    const accessId = String(accessRequest.id);
    requireStatus(await call(`/api/v1/admin/privacy/requests/${accessId}/verify`, "POST", {
      expectedRevision: 1, result: "verified", method: "existing_channel",
    }, String(owner.csrfToken)), 200, "verify unheld evidence requester");
    requireStatus(await call(`/api/v1/admin/privacy/requests/${accessId}/resolve`, "POST", {
      expectedRevision: 2, decision: "approve",
    }, String(owner.csrfToken)), 200, "approve unheld evidence access");
    const access = await call(`/api/v1/admin/privacy/requests/${accessId}/execute`, "POST", {
      expectedRevision: 3,
    }, String(owner.csrfToken));
    const accessRecord = (access.body.record ?? {}) as Json;
    const privateFieldsExposed = /objectKey|object_key|sha256|contentHash|private\/payment-evidence|imageBytes/i.test(JSON.stringify(accessRecord));
    return {
      anonymous: anonymous.status, managerCannotUpload: managerCannotUpload.status, cookUpload: cookUpload.status,
      cookList: cookList.status, uploaded: uploadResponse.status, created: uploaded.created, uploadState: evidence.status,
      replay: replay.status, replayCreated: replay.body.created,
      metadataCount: ((metadata.evidence as unknown[]) ?? []).length, fileStatus: evidenceFile.status,
      fileType: evidenceFile.headers.get("content-type"), fileCache: evidenceFile.headers.get("cache-control"),
      publicFile: publicFile.status, reviewed: reviewed.status, staleReview: staleReview.status,
      verified: verified.status, verifiedBody: verified.body, retentionEligibleAt: ((finalMetadata.evidence as Json[])[0] ?? {}).retentionEligibleAt,
      tooEarly: tooEarly.status, tooEarlyMessage: tooEarly.body.message,
      holdStatus: hold.status, holdActive: hold.body.active, heldDispose: heldDispose.status,
      heldDisposeMessage: heldDispose.body.message,
      heldPrivacyApproval: heldApproval.status, heldPrivacyDecision: heldDecision.decisionCode,
      evidencePrivacyAccess: access.status, evidencePrivacyRecord: accessRecord,
      privateFieldsExposed,
    };

    async function upload(paymentId: string, image: Uint8Array, token: string, key: string) {
      const form = new FormData();
      const buffer = new ArrayBuffer(image.byteLength);
      new Uint8Array(buffer).set(image);
      form.append("evidence", new Blob([buffer], { type: "image/png" }), "synthetic-slip.png");
      const response = await fetch(`/api/v1/staff/payments/${paymentId}/evidence`, {
        method: "POST", headers: { "X-CSRF-Token": token, "Idempotency-Key": key }, body: form,
      });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    }
    function png() {
      return Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/A0cAAAAASUVORK5CYII="),
        (character) => character.charCodeAt(0));
    }
  });

  expect(result.anonymous).toBe(401);
  expect(result.managerCannotUpload).toBe(403);
  expect(result.cookUpload).toBe(403);
  expect(result.cookList).toBe(403);
  expect(result.uploaded).toBe(201);
  expect(result.uploadState).toBe("pending");
  expect(result.replay).toBe(200);
  expect(result.replayCreated).toBe(false);
  expect(result.metadataCount).toBe(1);
  expect(result.fileStatus).toBe(200);
  expect(result.fileType).toBe("image/png");
  expect(result.fileCache).toContain("no-store");
  expect(result.publicFile).toBe(404);
  expect(result.reviewed).toBe(200);
  expect(result.staleReview).toBe(409);
  expect(result.verified, JSON.stringify(result.verifiedBody)).toBe(200);
  expect(result.retentionEligibleAt).not.toBeNull();
  expect(result.tooEarly).toBe(409);
  expect(result.tooEarlyMessage).toContain("360 days after the payment decision");
  expect(result.holdStatus).toBe(201);
  expect(result.holdActive).toBe(true);
  expect(result.heldDispose).toBe(409);
  expect(result.heldDisposeMessage).toContain("active legal hold");
  expect(result.heldPrivacyApproval).toBe(409);
  expect(result.heldPrivacyDecision).toBe("legal_hold");
  expect(result.evidencePrivacyAccess).toBe(200);
  expect(result.evidencePrivacyRecord).toMatchObject({ paymentStatus: "verified", dispositionStatus: "retained" });
  expect(result.privateFieldsExposed).toBe(false);
});
