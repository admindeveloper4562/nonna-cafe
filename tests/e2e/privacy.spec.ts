import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");
const reservationId = "f5000000-0000-4000-8000-000000000011";
const expiredReservationId = "synthetic-expired-privacy-reservation";
const statusToken = "b".repeat(64);
type ApiResult = { status: number; body: Record<string, unknown> };

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }) });
    return { status: response.status, body: await response.json() as { csrfToken?: string; user?: { role: string } } };
  }, userId);
}

async function post(page: Page, path: string, body: unknown, csrf: string): Promise<ApiResult> {
  return page.evaluate(async ({ requestPath, input, token }) => {
    const response = await fetch(requestPath, { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token }, body: JSON.stringify(input) });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }, { requestPath: path, input: body, token: csrf });
}

function localSql(sql: string) {
  const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", `--command=${sql}`, "--json"], {
    cwd: process.cwd(), encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  return JSON.parse(output) as Array<{ results?: Array<Record<string, unknown>> }>;
}

function localCount(sql: string) {
  return Number(localSql(sql)[0]?.results?.[0]?.count ?? 0);
}

async function createRequest(page: Page, csrf: string, requestType: string, recordType: string, targetId: string) {
  return post(page, "/api/v1/admin/privacy/requests", { idempotencyKey: randomUUID(), requestType, recordType, targetId }, csrf);
}

async function verifyAndApprove(page: Page, csrf: string, id: string) {
  const verified = await post(page, `/api/v1/admin/privacy/requests/${id}/verify`, { expectedRevision: 1, result: "verified", method: "existing_channel" }, csrf);
  expect(verified.status).toBe(200);
  const approved = await post(page, `/api/v1/admin/privacy/requests/${id}/resolve`, { expectedRevision: 2, decision: "approve" }, csrf);
  expect(approved.status).toBe(200);
  return approved;
}

test("owner completes verified access, correction, revocation, deletion, legal hold, and restore workflows", async ({ page }) => {
  await page.goto("/en/reservations");
  expect((await page.evaluate(async () => (await fetch("/api/v1/admin/privacy")).status))).toBe(401);
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  expect((await page.evaluate(async () => (await fetch("/api/v1/admin/privacy")).status))).toBe(403);
  expect((await post(page, "/api/v1/admin/privacy/reconcile-restored", {}, manager.body.csrfToken!)).status).toBe(403);

  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const csrf = owner.body.csrfToken!;
  const privacy = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as {
    retention: { eligibleCounts: { reservation: number; staff: number } };
    inventory: Array<{ recordType: string; sourceTable: string; accessClass: string; retentionClass: string }>;
  });
  const initiallyEligibleStaff = privacy.retention.eligibleCounts.staff;

  // Retention for former employees starts at the employment transition, not account creation.
  const recentResignation = new Date(Date.now() - 5 * 86_400_000).toISOString();
  const oldResignation = new Date(Date.now() - 100 * 86_400_000).toISOString();
  localSql(`
    UPDATE users SET status = 'disabled', created_at = '2000-01-01T00:00:00.000Z', updated_at = '${recentResignation}', revision = revision + 1 WHERE id = 'dev-staff';
    UPDATE employee_records SET employment_status = 'resigned', created_at = '2000-01-01T00:00:00.000Z', updated_at = '${recentResignation}', revision = revision + 1 WHERE id = 'synthetic-employee-receptionist';
    INSERT OR REPLACE INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      VALUES ('privacy-staff-retention-transition', 'dev-owner', 'employee.employment.status.changed', 'employee_record',
        'synthetic-employee-receptionist', 'privacy-staff-retention-transition', '${recentResignation}', '{"employmentStatus":"resigned"}')
  `);
  const afterRecentResignation = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as typeof privacy);
  expect(afterRecentResignation.retention.eligibleCounts.staff).toBe(initiallyEligibleStaff);
  localSql(`UPDATE employee_records SET updated_at = '${oldResignation}' WHERE id = 'synthetic-employee-receptionist';
    UPDATE users SET updated_at = '${oldResignation}' WHERE id = 'dev-staff';
    UPDATE audit_events SET occurred_at = '${oldResignation}' WHERE id = 'privacy-staff-retention-transition'`);
  const afterOldResignation = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as typeof privacy);
  expect(afterOldResignation.retention.eligibleCounts.staff).toBe(initiallyEligibleStaff + 1);

  expect(privacy.inventory.find((item) => item.recordType === "staff")).toMatchObject({
    sourceTable: expect.stringContaining("employee_records"),
    accessClass: "employee_owner_manager",
    retentionClass: "approved_policy_required",
  });
  expect(privacy.inventory.find((item) => item.recordType === "payment_evidence")).toMatchObject({
    sourceTable: expect.stringContaining("bill_payment_evidence"),
    accessClass: "reception_upload_owner_manager_review",
    retentionClass: "manual_owner_disposition",
  });
  const initiallyEligible = privacy.retention.eligibleCounts.reservation;
  expect(initiallyEligible).toBeGreaterThan(0);


  // The request was created years ago but only recently reached a terminal state.
  const transitionTime = new Date().toISOString();
  localSql(`
    UPDATE reservation_requests SET updated_at = '${transitionTime}' WHERE id = '${expiredReservationId}';
    INSERT INTO reservation_events
      (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
    VALUES ('synthetic-retention-transition', '${expiredReservationId}', 'synthetic-retention-transition',
      'pending', 'expired', 'dev-owner', 'synthetic', 'synthetic-retention-transition', '${transitionTime}', 1)
  `);
  const afterRecentTransition = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as typeof privacy);
  expect(afterRecentTransition.retention.eligibleCounts.reservation).toBe(initiallyEligible - 1);

  // A later edit must not restart retention when terminal history exists.
  localSql("UPDATE reservation_events SET occurred_at = '2020-01-01T00:00:00.000Z' WHERE id = 'synthetic-retention-transition'");
  const afterOldTransition = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as typeof privacy);
  expect(afterOldTransition.retention.eligibleCounts.reservation).toBe(initiallyEligible);

  const exception = await post(page, "/api/v1/admin/privacy/exceptions", {
    recordType: "reservation", recordId: expiredReservationId, reasonCode: "operational_need", expiresAt: null,
  }, csrf);
  expect(exception.status).toBe(201);
  const withException = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as {
    retention: { eligibleCounts: { reservation: number } };
  });
  expect(withException.retention.eligibleCounts.reservation).toBe(initiallyEligible - 1);
  expect((await post(page, `/api/v1/admin/privacy/exceptions/${exception.body.id}/revoke`, { expectedRevision: 1 }, csrf)).status).toBe(200);
  const afterException = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as {
    retention: { eligibleCounts: { reservation: number } };
  });
  expect(afterException.retention.eligibleCounts.reservation).toBe(initiallyEligible);

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Privacy & Data" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy & Data" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Data request queue" })).toBeVisible();
  const evidenceInventory = page.locator('[data-record-type="payment_evidence"]');
  await expect(evidenceInventory).toContainText("Reception upload; owner/manager review; private storage");
  await expect(evidenceInventory).toContainText("Manual owner disposition; an active legal hold blocks disposal.");
  await expect(page.locator('[data-record-type="staff"]')).toContainText("Owner/manager employee access");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  expect((await page.evaluate(async (token) => (await fetch(`/api/v1/reservations/${token}`)).status, statusToken))).toBe(200);
  localSql(`CREATE TABLE privacy_restore_reservation_test AS SELECT * FROM reservation_requests WHERE id = '${reservationId}'`);
  const revoke = await createRequest(page, csrf, "revoke_token", "reservation", reservationId);
  expect(revoke.status).toBe(201);
  const revokeId = String(revoke.body.id);
  await verifyAndApprove(page, csrf, revokeId);
  const revoked = await post(page, `/api/v1/admin/privacy/requests/${revokeId}/execute`, { expectedRevision: 3 }, csrf);
  expect(revoked).toMatchObject({ status: 200 });
  expect((await post(page, `/api/v1/admin/privacy/requests/${revokeId}/execute`, { expectedRevision: 3 }, csrf)).status).toBe(200);
  expect((await page.evaluate(async (token) => (await fetch(`/api/v1/reservations/${token}`)).status, statusToken))).toBe(404);

  const targetHash = createHash("sha256").update(`reservation:${reservationId}`).digest("hex");
  localSql(`UPDATE reservation_requests SET status_token_hash=(SELECT status_token_hash FROM privacy_restore_reservation_test WHERE id='${reservationId}'), status_token_revoked_at=NULL, revision=(SELECT revision FROM privacy_restore_reservation_test WHERE id='${reservationId}'), privacy_revision=(SELECT privacy_revision FROM privacy_restore_reservation_test WHERE id='${reservationId}') WHERE id='${reservationId}'; DELETE FROM privacy_token_revocations WHERE target_hash='${targetHash}'; DELETE FROM privacy_requests WHERE id='${revokeId}'`);
  const reconciled = await post(page, "/api/v1/admin/privacy/reconcile-restored", {}, csrf);
  expect(reconciled).toMatchObject({ status: 200, body: { complete: true, applied: 1 } });
  expect((await page.evaluate(async (token) => (await fetch(`/api/v1/reservations/${token}`)).status, statusToken))).toBe(404);

  const access = await createRequest(page, csrf, "access", "reservation", reservationId);
  const accessId = String(access.body.id);
  await verifyAndApprove(page, csrf, accessId);
  const accessResult = await post(page, `/api/v1/admin/privacy/requests/${accessId}/execute`, { expectedRevision: 3 }, csrf);
  expect(accessResult).toMatchObject({ status: 200, body: { status: "completed", record: { guestName: "Synthetic funnel guest A" } } });

  const correction = await post(page, "/api/v1/admin/privacy/requests", {
    idempotencyKey: randomUUID(), requestType: "correction", recordType: "reservation", targetId: reservationId,
    correction: { guestName: "Corrected synthetic guest" },
  }, csrf);
  expect(correction.status).toBe(201);
  const correctionId = String(correction.body.id);
  const correctionVerification = await post(page, `/api/v1/admin/privacy/requests/${correctionId}/verify`, { expectedRevision: 1, result: "verified", method: "existing_channel" }, csrf);
  expect(correctionVerification.status).toBe(200);
  expect((await post(page, `/api/v1/admin/privacy/requests/${correctionId}/resolve`, { expectedRevision: 2, decision: "approve" }, csrf)).status).toBe(200);
  expect((await post(page, `/api/v1/admin/privacy/requests/${correctionId}/execute`, { expectedRevision: 3 }, csrf)).status).toBe(200);

  const verifyCorrection = await createRequest(page, csrf, "access", "reservation", reservationId);
  const verifyCorrectionId = String(verifyCorrection.body.id);
  await verifyAndApprove(page, csrf, verifyCorrectionId);
  const corrected = await post(page, `/api/v1/admin/privacy/requests/${verifyCorrectionId}/execute`, { expectedRevision: 3 }, csrf);
  expect(corrected).toMatchObject({ status: 200, body: { record: { guestName: "Corrected synthetic guest" } } });

  localSql(`DROP TABLE IF EXISTS privacy_delete_restore_test; CREATE TABLE privacy_delete_restore_test AS SELECT * FROM reservation_requests WHERE id = '${reservationId}'`);
  const deletion = await createRequest(page, csrf, "delete", "reservation", reservationId);
  const deletionId = String(deletion.body.id);
  await verifyAndApprove(page, csrf, deletionId);
  expect((await post(page, `/api/v1/admin/privacy/requests/${deletionId}/execute`, { expectedRevision: 3 }, csrf)).status).toBe(200);
  expect((await post(page, `/api/v1/admin/privacy/requests/${deletionId}/execute`, { expectedRevision: 3 }, csrf)).status).toBe(200);
  expect((await createRequest(page, csrf, "delete", "reservation", reservationId)).status).toBe(404);

  const deletionTargetHash = createHash("sha256").update(`reservation:${reservationId}`).digest("hex");
  localSql(`INSERT INTO reservation_requests SELECT * FROM privacy_delete_restore_test; DELETE FROM privacy_tombstones WHERE record_type='reservation' AND target_hash='${deletionTargetHash}'; DELETE FROM privacy_requests WHERE id='${deletionId}'; DELETE FROM audit_events WHERE entity_id='${deletionId}' AND action='privacy.request.erasure-completed'`);
  expect(localCount(`SELECT COUNT(*) AS count FROM reservation_requests WHERE id='${reservationId}'`)).toBe(1);
  const deletionReconciled = await post(page, "/api/v1/admin/privacy/reconcile-restored", {}, csrf);
  expect(deletionReconciled).toMatchObject({ status: 200, body: { complete: true, applied: 1 } });
  expect(localCount(`SELECT COUNT(*) AS count FROM reservation_requests WHERE id='${reservationId}'`)).toBe(0);
  expect((await createRequest(page, csrf, "delete", "reservation", reservationId)).status).toBe(404);
  const auditRows = localSql("SELECT details_json FROM audit_events WHERE action LIKE 'privacy.%'")
    .flatMap((result) => result.results ?? []).map((row) => String(row.details_json ?? ""));
  expect(auditRows.length).toBeGreaterThan(0);
  expect(auditRows.join(" ")).not.toContain("Synthetic funnel guest A");
  expect(auditRows.join(" ")).not.toContain("Corrected synthetic guest");
  expect(auditRows.join(" ")).not.toContain("0000000001");

  const hold = await post(page, "/api/v1/admin/privacy/holds", { recordType: "reservation", recordId: "f5000000-0000-4000-8000-000000000012", reasonCode: "legal_review" }, csrf);
  expect(hold.status).toBe(201);
  const heldRequest = await createRequest(page, csrf, "delete", "reservation", "f5000000-0000-4000-8000-000000000012");
  const heldId = String(heldRequest.body.id);
  expect((await post(page, `/api/v1/admin/privacy/requests/${heldId}/verify`, { expectedRevision: 1, result: "verified", method: "existing_channel" }, csrf)).status).toBe(200);
  expect((await post(page, `/api/v1/admin/privacy/requests/${heldId}/resolve`, { expectedRevision: 2, decision: "approve" }, csrf)).status).toBe(409);
  const finalState = await page.evaluate(async () => await (await fetch("/api/v1/admin/privacy")).json() as { requests: Array<{ id: string; status: string; decisionCode: string | null }> });
  expect(finalState.requests.find((request) => request.id === heldId)).toMatchObject({ status: "denied", decisionCode: "legal_hold" });
});
