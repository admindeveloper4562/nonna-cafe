import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");

function futureBangkokDate(offsetHours = 48) {
  const date = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

async function createRequest(request: APIRequestContext, partySize: number, clientIp?: string) {
  const configuration = await (await request.get("/api/v1/reservation-config/public")).json() as {
    policy: { noticeVersion: string };
    serviceWindows: Array<{ weekday: number; startsAtLocal: string; zoneId: string | null }>;
  };
  const businessDate = futureBangkokDate();
  const weekday = new Date(`${businessDate}T12:00:00+07:00`).getUTCDay();
  const window = configuration.serviceWindows.find((item) => item.weekday === weekday);
  if (!window) throw new Error("No published synthetic reservation service window is available for the test date.");
  const response = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID(), ...(clientIp ? { "cf-connecting-ip": clientIp } : {}) },
    data: {
      locale: "en", businessDate, requestedTimeLocal: window.startsAtLocal, partySize,
      seatingPreference: window.zoneId, guestName: `Synthetic ${partySize}`, contactType: "phone", contactValue: "+66812345678",
      specialRequest: "synthetic test only", consentNoticeVersion: configuration.policy.noticeVersion, privacyNoticeAccepted: true,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<{ reference: string; statusToken: string }>;
}

function localSql(sql: string) {
  const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", `--command=${sql}`, "--json"], {
    cwd: process.cwd(), encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  return JSON.parse(output) as Array<{ results?: Array<Record<string, unknown>> }>;
}

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function transition(page: Page, id: string, csrfToken: string, input: unknown) {
  return page.evaluate(async ({ reservationId, csrf, payload }) => {
    const response = await fetch(`/api/v1/staff/reservations/${reservationId}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, { reservationId: id, csrf: csrfToken, payload: input });
}

async function apiMutation(page: Page, url: string, method: string, body: unknown, csrf: string) {
  return page.evaluate(async ({ path, methodName, payload, token }) => {
    const response = await fetch(path, {
      method: methodName,
      headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, { path: url, methodName: method, payload: body, token: csrf });
}

test("guest cancellation releases its table after a concurrent layout revision change", async ({ page, request }) => {
  await page.goto("/en/reservations");
  const reservation = await createRequest(request, 2, "203.0.113.75");
  const date = futureBangkokDate();
  const manager = await login(page, "dev-manager");
  const rows = await page.evaluate(async (dateFilter) => await (await fetch(`/api/v1/staff/reservations?date=${dateFilter}`)).json() as {
    items: Array<{ id: string; reference: string }>;
  }, date);
  const row = rows.items.find((item) => item.reference === reservation.reference);
  expect(row).toBeDefined();
  const confirmed = await transition(page, row!.id, manager.body.csrfToken!, {
    expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a",
  });
  expect(confirmed).toMatchObject({ status: 200, body: { status: "confirmed", revision: 2 } });
  const nextTableNumber = await page.evaluate(async () => {
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ id: string; tables: Array<{ tableNumber: number }> }> };
    return Math.max(0, ...(layout.zones.find((zone) => zone.id === "zone-test-a")?.tables.map((table) => table.tableNumber) ?? [])) + 1;
  });
  const table = await apiMutation(page, "/api/v1/admin/zones/zone-test-a/tables", "POST", {
    tableNumber: nextTableNumber, capacity: 2, layoutX: 42, layoutY: 42,
  }, manager.body.csrfToken!);
  expect(table.status).toBe(201);
  const tableId = (table.body as { id: string }).id;
  const assignment = await apiMutation(page, `/api/v1/staff/reservations/${row!.id}/tables`, "POST", {
    expectedRevision: 2, tableIds: [tableId],
  }, manager.body.csrfToken!);
  expect(assignment).toMatchObject({ status: 200, body: { revision: 3, tableIds: [tableId] } });

  const tableRevisionBeforeRace = localSql(`SELECT revision FROM dining_tables WHERE id='${tableId}'`)[0]?.results?.[0]?.revision as number;
  const trigger = `guest_cancel_layout_revision_race_${crypto.randomUUID().replaceAll("-", "")}`;
  localSql(`CREATE TRIGGER ${trigger} BEFORE UPDATE OF status ON reservation_requests
    WHEN OLD.id='${row!.id}' AND NEW.status='cancelled'
    BEGIN
      UPDATE dining_tables SET layout_x=layout_x+1, revision=revision+1, updated_at=NEW.updated_at
        WHERE id='${tableId}' AND operational_status='reserved';
    END`);
  try {
    const cancelled = await request.post(`/api/v1/reservations/${reservation.statusToken}/cancel`);
    expect(cancelled.status(), await cancelled.text()).toBe(200);
    expect(await cancelled.json()).toMatchObject({ reference: reservation.reference, status: "cancelled" });
  } finally {
    localSql(`DROP TRIGGER IF EXISTS ${trigger}`);
  }
  const tableState = await page.evaluate(async (id) => {
    const response = await fetch("/api/v1/staff/tables/cleaning");
    const body = await response.json() as { tables: Array<{ id: string; status: string }> };
    return body.tables.find((item) => item.id === id)?.status;
  }, tableId);
  expect(tableState).toBe("available");
  expect(localSql(`SELECT revision FROM dining_tables WHERE id='${tableId}'`)[0]?.results?.[0]?.revision)
    .toBe(tableRevisionBeforeRace + 2);
  const release = localSql(`SELECT released_by AS releasedBy, release_actor_type AS releaseActorType, release_reason AS releaseReason FROM reservation_table_allocations WHERE reservation_id='${row!.id}' AND table_id='${tableId}'`)[0]?.results?.[0];
  expect(release).toMatchObject({ releasedBy: null, releaseActorType: "guest", releaseReason: "cancelled" });
});

test("staff confirmation is role-checked, revision-guarded and capacity-safe", async ({ page, request }) => {
  await page.goto("/en/reservations");
  const primary = await createRequest(request, 4);
  const colliding = await createRequest(request, 1);
  const competingA = await createRequest(request, 4);
  const competingB = await createRequest(request, 4);
  const date = futureBangkokDate();

  expect((await page.evaluate(async () => (await fetch("/api/v1/staff/reservations")).status))).toBe(401);
  const marketing = await login(page, "dev-marketing");
  expect(marketing.status).toBe(201);
  expect((await page.evaluate(async (dateFilter) => (await fetch(`/api/v1/staff/reservations?date=${dateFilter}`)).status, date))).toBe(403);

  const floorManager = await login(page, "dev-manager");
  const nextTableNumber = await page.evaluate(async () => {
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ id: string; tables: Array<{ tableNumber: number }> }> };
    const numbers = layout.zones.find((zone) => zone.id === "zone-test-a")?.tables.map((table) => table.tableNumber) ?? [];
    return Math.max(0, ...numbers) + 1;
  });
  const floorTable = await apiMutation(page, "/api/v1/admin/zones/zone-test-a/tables", "POST", {
    tableNumber: nextTableNumber, capacity: 4, layoutX: 50, layoutY: 50,
  }, floorManager.body.csrfToken!);
  expect(floorTable.status).toBe(201);
  const tableId = (floorTable.body as { id: string }).id;
  const alternateTable = await apiMutation(page, "/api/v1/admin/zones/zone-test-a/tables", "POST", {
    tableNumber: nextTableNumber + 1, capacity: 4, layoutX: 55, layoutY: 50,
  }, floorManager.body.csrfToken!);
  expect(alternateTable.status).toBe(201);
  const alternateTableId = (alternateTable.body as { id: string }).id;

  const staff = await login(page, "dev-staff");
  expect(staff.status).toBe(201);
  const listResponse = await page.evaluate(async (dateFilter) => {
    const response = await fetch(`/api/v1/staff/reservations?date=${dateFilter}`);
    return { status: response.status, data: await response.json() as { items: Array<{ id: string; reference: string; revision: number }> } };
  }, date);
  expect(listResponse.status).toBe(200);
  const primaryRow = listResponse.data.items.find((item) => item.reference === primary.reference);
  const collidingRow = listResponse.data.items.find((item) => item.reference === colliding.reference);
  const competingRows = listResponse.data.items.filter((item) => [competingA.reference, competingB.reference].includes(item.reference));
  expect(primaryRow).toBeDefined();
  expect(primaryRow).not.toHaveProperty("contactValue");
  expect(competingRows).toHaveLength(2);
  let csrf = (await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken));
  const staffDetail = await page.evaluate(async (reservationId) => {
    const response = await fetch(`/api/v1/staff/reservations/${reservationId}`);
    return { status: response.status, body: await response.json() as { contactValue?: string } };
  }, primaryRow!.id);
  expect(staffDetail).toMatchObject({ status: 200, body: { contactValue: "+66812345678" } });

  const unauthorizedMutation = await page.evaluate(async ({ id }) => {
    const response = await fetch(`/api/v1/staff/reservations/${id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    return response.status;
  }, { id: primaryRow!.id });
  expect(unauthorizedMutation).toBe(403);

  const confirmed = await transition(page, primaryRow!.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" });
  expect(confirmed.status).toBe(200);
  expect(confirmed.body).toMatchObject({ status: "confirmed", revision: 2, zoneId: "zone-test-a" });
  const arrivalOptions = await page.evaluate(async (reservationId) => {
    const response = await fetch(`/api/v1/staff/reservations/${reservationId}/arrival-options`);
    return { status: response.status, body: await response.json() as { zoneId: string; partySize: number; tables: Array<{ id: string; capacity: number }>; compatiblePairs: unknown[] } };
  }, primaryRow!.id);
  expect(arrivalOptions).toMatchObject({ status: 200, body: { zoneId: "zone-test-a", partySize: 4 } });
  expect(arrivalOptions.body.tables).toContainEqual(expect.objectContaining({ id: tableId, capacity: 4 }));
  const sessionsBeforeArrival = await page.evaluate(async () => {
    const response = await fetch("/api/v1/staff/dining-sessions");
    const body = await response.json() as { sessions: Array<{ id: string }> };
    return body.sessions.length;
  });
  const noTables = await transition(page, primaryRow!.id, csrf, { expectedRevision: 2, action: "arrived", reasonCode: "guest_arrived", zoneId: null });
  expect(noTables.status).toBe(422);
  const stale = await transition(page, primaryRow!.id, csrf, { expectedRevision: 1, action: "arrived", reasonCode: "guest_arrived", zoneId: null, tableIds: [tableId] });
  expect(stale.status).toBe(409);
  const noOrphan = await page.evaluate(async ({ tableId, reservationId }) => {
    const [sessionsResponse, tablesResponse, statusResponse] = await Promise.all([
      fetch("/api/v1/staff/dining-sessions"), fetch("/api/v1/staff/tables/cleaning"), fetch(`/api/v1/staff/reservations/${reservationId}`),
    ]);
    const sessions = await sessionsResponse.json() as { sessions: Array<{ id: string }> };
    const tables = await tablesResponse.json() as { tables: Array<{ id: string; status: string }> };
    const status = await statusResponse.json() as { status: string };
    return { sessionCount: sessions.sessions.length, table: tables.tables.find((item) => item.id === tableId)?.status, status: status.status };
  }, { tableId, reservationId: primaryRow!.id });
  expect(noOrphan).toMatchObject({ table: "available", status: "confirmed" });
  expect(noOrphan.sessionCount).toBe(sessionsBeforeArrival);

  const managerForClosure = await login(page, "dev-manager");
  const closeTable = await apiMutation(page, `/api/v1/staff/tables/${tableId}/status`, "POST", {
    expectedRevision: 1, nextStatus: "unavailable", reasonCode: "temporary_closure",
  }, managerForClosure.body.csrfToken!);
  expect(closeTable.status).toBe(200);
  const staffForBlockedArrival = await login(page, "dev-staff");
  csrf = staffForBlockedArrival.body.csrfToken!;
  const blockedArrival = await transition(page, primaryRow!.id, csrf, { expectedRevision: 2, action: "arrived", reasonCode: "guest_arrived", zoneId: null, tableIds: [tableId] });
  expect(blockedArrival.status).toBe(409);
  const managerForBlockedState = await login(page, "dev-manager");
  csrf = managerForBlockedState.body.csrfToken!;
  const blockedState = await page.evaluate(async ({ tableId, reservationId }) => {
    const [sessionsResponse, zonesResponse, statusResponse] = await Promise.all([
      fetch("/api/v1/staff/dining-sessions"), fetch("/api/v1/admin/zones"), fetch(`/api/v1/staff/reservations/${reservationId}`),
    ]);
    const sessions = await sessionsResponse.json() as { sessions: Array<{ id: string }> };
    const zones = await zonesResponse.json() as { zones: Array<{ tables: Array<{ id: string; status: string }> }> };
    const status = await statusResponse.json() as { status: string };
    return { sessionCount: sessions.sessions.length, table: zones.zones.flatMap((zone) => zone.tables).find((item) => item.id === tableId)?.status, status: status.status };
  }, { tableId, reservationId: primaryRow!.id });
  expect(blockedState).toMatchObject({ table: "unavailable", status: "confirmed" });
  expect(blockedState.sessionCount).toBe(sessionsBeforeArrival);

  const reopenTable = await apiMutation(page, `/api/v1/staff/tables/${tableId}/status`, "POST", {
    expectedRevision: 2, nextStatus: "available", reasonCode: "reopened",
  }, csrf);
  expect(reopenTable.status).toBe(200);

  const eventCreated = await apiMutation(page, "/api/v1/admin/private-events", "POST", {
    reservationId: primaryRow!.id, expectedReservationRevision: 2, eventLabel: "Synthetic arrival integration",
  }, csrf);
  expect(eventCreated.status).toBe(201);
  const eventId = (eventCreated.body as { id: string }).id;
  const preorderDraft = await apiMutation(page, `/api/v1/admin/private-events/${eventId}/preorders`, "PUT", {
    expectedRevision: 1, items: [{ itemId: "item-sample-recommended", locale: "en", quantity: 2 }],
  }, csrf);
  expect(preorderDraft).toMatchObject({ status: 200, body: { event: { preorderStatus: "draft" }, items: [{ quantity: 2 }] } });
  const preorderApproval = await apiMutation(page, `/api/v1/admin/private-events/${eventId}/preorders/approve`, "POST", {
    expectedRevision: 2,
  }, csrf);
  expect(preorderApproval).toMatchObject({ status: 200, body: { event: { preorderStatus: "approved" } } });

  const staffForArrival = await login(page, "dev-staff");
  csrf = staffForArrival.body.csrfToken!;
  const duplicateArrivals = await Promise.all([1, 2].map(() => transition(page, primaryRow!.id, csrf, {
    expectedRevision: 2, action: "arrived", reasonCode: "guest_arrived", zoneId: null, tableIds: [tableId],
  })));
  expect(duplicateArrivals.map((result) => result.status).sort()).toEqual([200, 409]);
  const arrived = duplicateArrivals.find((result) => result.status === 200)!;
  expect(arrived.status).toBe(200);
  expect(arrived.body).toMatchObject({ status: "arrived", revision: 3, zoneId: "zone-test-a", tableCount: 1 });
  const diningSessionId = (arrived.body as { diningSessionId: string }).diningSessionId;
  expect(diningSessionId).toMatch(/^[a-f0-9-]{36}$/i);
  const occupied = await page.evaluate(async ({ tableId, sessionId }) => {
    const [sessionsResponse, tableResponse] = await Promise.all([fetch("/api/v1/staff/dining-sessions"), fetch("/api/v1/staff/tables/cleaning")]);
    const sessions = await sessionsResponse.json() as { sessions: Array<{ id: string; partySize: number; tables: Array<{ displayId: string }> }> };
    const tables = await tableResponse.json() as { tables: Array<{ id: string; status: string; revision: number }> };
    return { sessionCount: sessions.sessions.length, session: sessions.sessions.find((item) => item.id === sessionId), table: tables.tables.find((item) => item.id === tableId) };
  }, { tableId, sessionId: diningSessionId });
  expect(occupied.sessionCount).toBe(sessionsBeforeArrival + 1);
  expect(occupied.session).toMatchObject({ id: diningSessionId, partySize: 4 });
  expect(occupied.table?.status).toBe("occupied");
  expect(await (await request.get(`/api/v1/reservations/${primary.statusToken}`)).json()).toMatchObject({ status: "arrived" });

  await login(page, "dev-manager");
  const eventPreorders = await page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/admin/private-events/${id}/preorders`);
    return { status: response.status, body: await response.json() as {
      event: { status: string; diningSessionId: string | null; preorderStatus: string };
      conversionStatus: string; items: Array<{ itemName: string; quantity: number }>;
    } };
  }, eventId);
  expect(eventPreorders).toMatchObject({
    status: 200,
    body: {
      event: { status: "arrived", diningSessionId, preorderStatus: "pending_conversion" },
      conversionStatus: "pending_conversion", items: [{ quantity: 2 }],
    },
  });
  const eventList = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/private-events");
    return await response.json() as { events: Array<Record<string, unknown>> };
  });
  const eventProjection = eventList.events.find((event) => event.id === eventId);
  expect(eventProjection).toMatchObject({ status: "arrived", diningSessionId });
  expect(eventProjection).not.toHaveProperty("guestName");
  expect(eventProjection).not.toHaveProperty("contactValue");
  expect(JSON.stringify(eventProjection)).not.toContain("+66812345678");

  csrf = (await login(page, "dev-staff")).body.csrfToken!;
  const invalid = await transition(page, collidingRow!.id, csrf, { expectedRevision: 1, action: "arrived", reasonCode: "guest_arrived", zoneId: null });
  expect(invalid.status).toBe(422);
  const fullZone = await transition(page, collidingRow!.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" });
  expect(fullZone.status).toBe(409);
  expect(await (await request.get(`/api/v1/reservations/${colliding.statusToken}`)).json()).toMatchObject({ status: "pending" });
  expect((await transition(page, primaryRow!.id, csrf, { expectedRevision: 3, action: "arrived", reasonCode: "guest_arrived", zoneId: null, tableIds: [tableId] })).status).toBe(422);
  const closedSession = await apiMutation(page, `/api/v1/staff/dining-sessions/${diningSessionId}/close`, "POST", { expectedRevision: 1 }, csrf);
  expect(closedSession).toMatchObject({ status: 200, body: { status: "closed", cleaningTableCount: 1 } });
  const cleaningTable = await page.evaluate(async (tableId) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; revision: number; status: string }> };
    return body.tables.find((table) => table.id === tableId);
  }, tableId);
  expect(cleaningTable?.status).toBe("needs_cleaning");
  const cleaningStarted = await apiMutation(page, `/api/v1/staff/tables/${tableId}/status`, "POST", {
    expectedRevision: cleaningTable!.revision, nextStatus: "cleaning", reasonCode: "cleaning_started",
  }, csrf);
  expect(cleaningStarted.status).toBe(200);
  expect((await apiMutation(page, `/api/v1/staff/tables/${tableId}/status`, "POST", {
    expectedRevision: (cleaningStarted.body as { revision: number }).revision, nextStatus: "available", reasonCode: "cleaning_completed",
  }, csrf)).status).toBe(200);
  const freedZone = await transition(page, collidingRow!.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" });
  expect(freedZone).toMatchObject({ status: 200, body: { status: "confirmed", revision: 2 } });
  const assignmentRace = await Promise.all([
    apiMutation(page, `/api/v1/staff/reservations/${collidingRow!.id}/tables`, "POST", { expectedRevision: 2, tableIds: [tableId] }, csrf),
    apiMutation(page, `/api/v1/staff/reservations/${collidingRow!.id}/tables`, "POST", { expectedRevision: 2, tableIds: [alternateTableId] }, csrf),
  ]);
  expect(assignmentRace.map(({ status }) => status).sort()).toEqual([200, 409]);
  const winningAssignment = assignmentRace.find(({ status }) => status === 200)!;
  expect(winningAssignment.body).toMatchObject({ revision: 3 });
  const assignedBeforeReassignment = await page.evaluate(async (reservationId) => {
    const response = await fetch(`/api/v1/staff/reservations/${reservationId}/arrival-options`);
    return await response.json() as { assignedTableIds: string[] };
  }, collidingRow!.id);
  const raceWinnerTableId = (winningAssignment.body as { tableIds: string[] }).tableIds[0]!;
  const raceLoserTableId = [tableId, alternateTableId].find((id) => id !== raceWinnerTableId)!;
  expect(assignedBeforeReassignment.assignedTableIds).toEqual([raceWinnerTableId]);
  const raceTableStates = await page.evaluate(async (ids) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; status: string }> };
    return ids.map((id) => body.tables.find((table) => table.id === id)?.status);
  }, [raceWinnerTableId, raceLoserTableId]);
  expect(raceTableStates).toEqual(["reserved", "available"]);
  const reassigned = await apiMutation(page, `/api/v1/staff/reservations/${collidingRow!.id}/tables`, "POST", {
    expectedRevision: 3, tableIds: [raceLoserTableId],
  }, csrf);
  expect(reassigned).toMatchObject({ status: 200, body: { revision: 4, tableIds: [raceLoserTableId] } });
  const reservedBeforeCancellation = await page.evaluate(async (id) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; status: string }> };
    return body.tables.find((table) => table.id === id)?.status;
  }, raceLoserTableId);
  expect(reservedBeforeCancellation).toBe("reserved");
  const releasedAfterReassignment = await page.evaluate(async (id) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; status: string }> };
    return body.tables.find((table) => table.id === id)?.status;
  }, raceWinnerTableId);
  expect(releasedAfterReassignment).toBe("available");
  const cancelled = await transition(page, collidingRow!.id, csrf, { expectedRevision: 4, action: "cancel", reasonCode: "staff_cancelled", zoneId: null });
  expect(cancelled).toMatchObject({ status: 200, body: { status: "cancelled", revision: 5 } });
  const releasedAfterCancellation = await page.evaluate(async (id) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; status: string }> };
    return body.tables.find((table) => table.id === id)?.status;
  }, alternateTableId);
  expect(releasedAfterCancellation).toBe("available");

  const noShow = await createRequest(request, 1);
  const noShowRow = await page.evaluate(async ({ dateFilter, reference }) => {
    const body = await (await fetch(`/api/v1/staff/reservations?date=${dateFilter}`)).json() as { items: Array<{ id: string; reference: string }> };
    return body.items.find((item) => item.reference === reference);
  }, { dateFilter: date, reference: noShow.reference });
  expect(noShowRow).toBeDefined();
  expect((await transition(page, noShowRow!.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" })).status).toBe(200);
  expect((await apiMutation(page, `/api/v1/staff/reservations/${noShowRow!.id}/tables`, "POST", {
    expectedRevision: 2, tableIds: [tableId],
  }, csrf)).status).toBe(200);
  const noShowTransition = await transition(page, noShowRow!.id, csrf, { expectedRevision: 3, action: "no_show", reasonCode: "guest_no_show", zoneId: null });
  expect(noShowTransition).toMatchObject({ status: 200, body: { status: "no_show", revision: 4 } });
  const releasedAfterNoShow = await page.evaluate(async (id) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; status: string }> };
    return body.tables.find((table) => table.id === id)?.status;
  }, tableId);
  expect(releasedAfterNoShow).toBe("available");

  const tableRaceA = await createRequest(request, 2);
  const tableRaceB = await createRequest(request, 2);
  const tableRaceRows = await page.evaluate(async ({ dateFilter, references }) => {
    const response = await fetch(`/api/v1/staff/reservations?date=${dateFilter}`);
    const body = await response.json() as { items: Array<{ id: string; reference: string }> };
    return body.items.filter((item) => references.includes(item.reference));
  }, { dateFilter: date, references: [tableRaceA.reference, tableRaceB.reference] });
  expect(tableRaceRows).toHaveLength(2);
  for (const row of tableRaceRows) {
    expect((await transition(page, row.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" })).status).toBe(200);
  }
  const sessionsBeforeTableRace = await page.evaluate(async () => {
    const body = await (await fetch("/api/v1/staff/dining-sessions")).json() as { sessions: Array<{ id: string }> };
    return body.sessions.length;
  });
  const tableRaceArrivals = await Promise.all(tableRaceRows.map((row) => transition(page, row.id, csrf, {
    expectedRevision: 2, action: "arrived", reasonCode: "guest_arrived", zoneId: null, tableIds: [tableId],
  })));
  expect(tableRaceArrivals.map((result) => result.status).sort()).toEqual([200, 409]);
  const tableRaceWinnerIndex = tableRaceArrivals.findIndex((result) => result.status === 200);
  const tableRaceLoserIndex = 1 - tableRaceWinnerIndex;
  const tableRaceWinner = tableRaceRows[tableRaceWinnerIndex]!;
  const tableRaceLoser = tableRaceRows[tableRaceLoserIndex]!;
  const tableRaceSessionId = (tableRaceArrivals[tableRaceWinnerIndex]!.body as { diningSessionId: string }).diningSessionId;
  const tableRaceState = await page.evaluate(async ({ tableId, sessionId, winnerId, loserId }) => {
    const [sessionsResponse, tablesResponse, winnerResponse, loserResponse] = await Promise.all([
      fetch("/api/v1/staff/dining-sessions"), fetch("/api/v1/staff/tables/cleaning"),
      fetch(`/api/v1/staff/reservations/${winnerId}`), fetch(`/api/v1/staff/reservations/${loserId}`),
    ]);
    const sessions = await sessionsResponse.json() as { sessions: Array<{ id: string; tables: Array<{ displayId: string }> }> };
    const tables = await tablesResponse.json() as { tables: Array<{ id: string; status: string }> };
    const winner = await winnerResponse.json() as { status: string };
    const loser = await loserResponse.json() as { status: string };
    return { sessionCount: sessions.sessions.length, session: sessions.sessions.find((item) => item.id === sessionId),
      table: tables.tables.find((item) => item.id === tableId)?.status, winner: winner.status, loser: loser.status };
  }, { tableId, sessionId: tableRaceSessionId, winnerId: tableRaceWinner.id, loserId: tableRaceLoser.id });
  expect(tableRaceState.sessionCount).toBe(sessionsBeforeTableRace + 1);
  expect(tableRaceState).toMatchObject({ session: { id: tableRaceSessionId }, table: "occupied", winner: "arrived", loser: "confirmed" });
  expect((await page.evaluate(async (reservationId) => (await fetch(`/api/v1/staff/reservations/${reservationId}/arrival-options`)).status, tableRaceLoser.id))).toBe(200);
  expect((await apiMutation(page, `/api/v1/staff/dining-sessions/${tableRaceSessionId}/close`, "POST", { expectedRevision: 1 }, csrf))
    .body).toMatchObject({ status: "closed", cleaningTableCount: 1 });
  const tableRaceCleaning = await page.evaluate(async (id) => {
    const body = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; revision: number }> };
    return body.tables.find((table) => table.id === id);
  }, tableId);
  const tableRaceStarted = await apiMutation(page, `/api/v1/staff/tables/${tableId}/status`, "POST", {
    expectedRevision: tableRaceCleaning!.revision, nextStatus: "cleaning", reasonCode: "cleaning_started",
  }, csrf);
  expect(tableRaceStarted.status).toBe(200);
  expect((await apiMutation(page, `/api/v1/staff/tables/${tableId}/status`, "POST", {
    expectedRevision: (tableRaceStarted.body as { revision: number }).revision, nextStatus: "available", reasonCode: "cleaning_completed",
  }, csrf)).status).toBe(200);
  expect((await transition(page, tableRaceLoser.id, csrf, { expectedRevision: 2, action: "cancel", reasonCode: "staff_cancelled", zoneId: null })).status).toBe(200);

  const results = await Promise.all(competingRows.map((row) => transition(page, row.id, csrf, {
    expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-b",
  })));
  expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  expect(results.filter((result) => result.status === 200)).toHaveLength(1);

  const configBefore = await page.evaluate(async () => await (await fetch("/api/v1/staff/reservation-config")).json() as {
    zones: Array<{ id: string; nameTh: string; nameEn: string; capacity: number; active: boolean; revision: number }>;
    serviceWindows: Array<{ id: string; zoneId: string | null; weekday: number; startsAtLocal: string; endsAtLocal: string; durationMinutes: number; active: boolean; revision: number }>;
    blackouts: Array<{ id: string; businessDate: string; zoneId: string | null; active: boolean; revision: number }>;
    policy: { minLeadMinutes: number };
    latestPolicy: { mode: "synthetic"; enabled: boolean; timeZone: "Asia/Bangkok"; minLeadMinutes: number; maxAdvanceDays: number; minPartySize: number; maxPartySize: number; defaultDurationMinutes: number; statusTokenTtlHours: number; noticeVersion: string };
    currentPolicyRevision: number; latestPolicyRevision: number; latestPolicyState: string;
  });
  const zoneB = configBefore.zones.find((zone) => zone.id === "zone-test-b")!;
  expect(configBefore.latestPolicyState).toBe("published");
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: zoneB.revision, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 3, active: true,
  }, csrf)).status).toBe(403);

  const manager = await login(page, "dev-manager");
  const managerCsrf = manager.body.csrfToken!;
  const beforeFeedback = await page.evaluate(async () => await (await fetch("/api/v1/admin/feedback/summary")).json() as { total: number; synthetic: number; averageOverall: number | null });
  localSql(`INSERT OR REPLACE INTO page_publications (page_id, locale, revision_id, published_at)
    VALUES ('page_privacy', 'en', 'fixture-privacy-en-001', '2026-12-03T00:00:00.000Z')`);
  const privacyResponse = await request.get("/api/v1/public/pages/privacy?locale=en");
  expect(privacyResponse.status()).toBe(200);
  const privacyPage = await privacyResponse.json() as { revision: number };
  const arrivalFeedback = await request.post("/api/v1/feedback", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { locale: "en", overallRating: 4, foodRating: 4, serviceRating: 5, atmosphereRating: 4,
      comment: "Synthetic feedback after arrival.", noticeVersion: String(privacyPage.revision), privacyNoticeAccepted: true },
  });
  expect(arrivalFeedback.status()).toBe(201);
  expect(await arrivalFeedback.json()).toMatchObject({ synthetic: true });
  const feedbackOps = await page.evaluate(async () => {
    const [summaryResponse, listResponse] = await Promise.all([
      fetch("/api/v1/admin/feedback/summary"), fetch("/api/v1/admin/feedback?state=all"),
    ]);
    return {
      summaryStatus: summaryResponse.status,
      summary: await summaryResponse.json() as { total: number; synthetic: number; averageOverall: number | null },
      listStatus: listResponse.status,
      list: await listResponse.json() as { entries: Array<{ comment: string | null; synthetic: boolean }> },
    };
  });
  const expectedAverage = Math.round((((beforeFeedback.averageOverall ?? 0) * beforeFeedback.total + 4) / (beforeFeedback.total + 1)) * 100) / 100;
  expect(feedbackOps).toMatchObject({ summaryStatus: 200, summary: { total: beforeFeedback.total + 1, synthetic: beforeFeedback.synthetic + 1, averageOverall: expectedAverage }, listStatus: 200 });
  expect(feedbackOps.list.entries).toContainEqual(expect.objectContaining({ comment: "Synthetic feedback after arrival.", synthetic: true }));

  const weekday = new Date(`${date}T12:00:00+07:00`).getUTCDay();
  const window = configBefore.serviceWindows.find((item) => item.weekday === weekday)!;
  const editableWindow = { zoneId: window.zoneId, weekday: window.weekday, startsAtLocal: window.startsAtLocal, endsAtLocal: window.endsAtLocal, durationMinutes: window.durationMinutes, active: window.active };
  const windowBody = { zoneId: null, weekday, startsAtLocal: "19:00", endsAtLocal: "23:00", durationMinutes: 120, active: true };
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, startsAtLocal: "16:00", endsAtLocal: "19:00", durationMinutes: 240 }, managerCsrf)).status).toBe(422);
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, startsAtLocal: "12:00" }, managerCsrf)).status).toBe(409);
  const createdWindow = await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", windowBody, managerCsrf);
  expect(createdWindow).toMatchObject({ status: 201, body: { weekday, startsAtLocal: "19:00", synthetic: true, revision: 1 } });
  expect((await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", windowBody, managerCsrf)).status).toBe(409);
  expect((await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", { ...windowBody, startsAtLocal: "20:00", endsAtLocal: "22:00" }, managerCsrf)).status).toBe(409);
  const revisedWindow = await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, endsAtLocal: "18:45" }, managerCsrf);
  expect(revisedWindow).toMatchObject({ status: 200, body: { revision: 2 } });
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, endsAtLocal: "18:30" }, managerCsrf)).status).toBe(409);

  expect((await apiMutation(page, "/api/v1/admin/reservation-config/blackouts", "POST", { businessDate: date, zoneId: "zone-test-b", reasonCode: "maintenance" }, managerCsrf)).status).toBe(409);
  const closureDate = futureBangkokDate(120);
  const closure = await apiMutation(page, "/api/v1/admin/reservation-config/blackouts", "POST", { businessDate: closureDate, zoneId: null, reasonCode: "private_event" }, managerCsrf);
  expect(closure).toMatchObject({ status: 201, body: { revision: 1, active: true } });
  const closedRequest = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { locale: "en", businessDate: closureDate, requestedTimeLocal: "11:00", partySize: 2, seatingPreference: null,
      guestName: "Synthetic closure check", contactType: "phone", contactValue: "+66812345678", specialRequest: null,
      consentNoticeVersion: "synthetic-development-v2", privacyNoticeAccepted: true },
  });
  expect(closedRequest.status()).toBe(422);
  expect(await closedRequest.json()).toMatchObject({ fieldErrors: { requestedTimeLocal: expect.any(Array) } });
  const closureId = (closure.body as { id: string }).id;
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/blackouts/${closureId}`, "PATCH", { expectedRevision: 1, active: false }, managerCsrf)).status).toBe(200);
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/blackouts/${closureId}`, "PATCH", { expectedRevision: 1, active: true }, managerCsrf)).status).toBe(409);
  const closureWeekday = new Date(`${closureDate}T12:00:00+07:00`).getUTCDay();
  const closureWindow = configBefore.serviceWindows.find((item) => item.weekday === closureWeekday)!;
  const zoneWindow = await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", {
    zoneId: "zone-test-a", weekday: closureWeekday, startsAtLocal: "20:00", endsAtLocal: "23:00", durationMinutes: 120, active: true,
  }, managerCsrf);
  expect(zoneWindow).toMatchObject({ status: 201, body: { weekday: closureWeekday, zoneId: "zone-test-a", active: true } });
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${closureWindow.id}`, "PATCH", {
    zoneId: closureWindow.zoneId, weekday: closureWindow.weekday, startsAtLocal: closureWindow.startsAtLocal,
    endsAtLocal: closureWindow.endsAtLocal, durationMinutes: closureWindow.durationMinutes, active: false, expectedRevision: closureWindow.revision,
  }, managerCsrf)).status).toBe(200);
  const reopenedRequest = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { locale: "en", businessDate: closureDate, requestedTimeLocal: "20:00", partySize: 2, seatingPreference: null,
      guestName: "Synthetic zone-window check", contactType: "phone", contactValue: "+66812345678", specialRequest: null,
      consentNoticeVersion: configBefore.latestPolicy.noticeVersion, privacyNoticeAccepted: true },
  });
  expect(reopenedRequest.status(), await reopenedRequest.text()).toBe(201);
  const reopenedReceipt = await reopenedRequest.json() as { reference: string; statusToken: string };

  const usedCapacity = await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: zoneB.revision, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 3, active: true,
  }, managerCsrf);
  expect(usedCapacity.status).toBe(409);
  const expanded = await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: zoneB.revision, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 7, active: true,
  }, managerCsrf);
  expect(expanded).toMatchObject({ status: 200, body: { capacity: 7, revision: 2 } });
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: 2, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 6, active: true,
  }, managerCsrf)).status).toBe(200);

  const draft = await apiMutation(page, "/api/v1/admin/reservation-policy", "POST", {
    ...configBefore.latestPolicy, expectedRevision: configBefore.latestPolicyRevision, minLeadMinutes: 61,
  }, managerCsrf);
  expect(draft).toMatchObject({ status: 201, body: { revision: 2, state: "draft" } });
  const stillPublished = await page.evaluate(async () => await (await fetch("/api/v1/staff/reservation-config")).json() as { policy: { minLeadMinutes: number }; latestPolicy: { minLeadMinutes: number }; currentPolicyRevision: number; latestPolicyState: string });
  expect(stillPublished).toMatchObject({ policy: { minLeadMinutes: 60 }, latestPolicy: { minLeadMinutes: 61 }, currentPolicyRevision: 1, latestPolicyState: "draft" });
  expect((await apiMutation(page, "/api/v1/admin/reservation-policy/2/approve", "POST", { expectedRevision: 2 }, managerCsrf)).status).toBe(200);
  expect((await apiMutation(page, "/api/v1/admin/reservation-policy/2/publish", "POST", { expectedRevision: 2 }, managerCsrf)).status).toBe(403);
  const owner = await login(page, "dev-owner");
  expect((await apiMutation(page, "/api/v1/admin/reservation-policy/2/publish", "POST", { expectedRevision: 2 }, owner.body.csrfToken!)).status).toBe(200);
  const published = await page.evaluate(async () => await (await fetch("/api/v1/staff/reservation-config")).json() as { policy: { minLeadMinutes: number }; latestPolicyState: string });
  expect(published).toMatchObject({ policy: { minLeadMinutes: 61 }, latestPolicyState: "published" });

  const notifications = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/notifications");
    return { status: response.status, body: await response.json() as { items: Array<{ id: string; state: string; attempts: number; reference: string }> } };
  });
  expect(notifications.status).toBe(200);
  expect(notifications.body.items.some((item) => item.state === "pending")).toBe(true);
  const processFailure = await apiMutation(page, "/api/v1/admin/notifications/process", "POST", { limit: 1, syntheticOutcome: "transient_failure" }, owner.body.csrfToken!);
  expect(processFailure).toMatchObject({ status: 200, body: { processed: 1, retry: 1, synthetic: true } });
  const failedQueue = await page.evaluate(async () => await (await fetch("/api/v1/admin/notifications")).json() as { items: Array<{ id: string; state: string; attempts: number }> });
  const failedNotification = failedQueue.items.find((item) => item.state === "retry" && item.attempts === 1)!;
  expect(failedNotification).toBeDefined();
  const unchangedReservation = await request.get(`/api/v1/reservations/${primary.statusToken}`);
  expect(await unchangedReservation.json()).toMatchObject({ status: "arrived" });
  expect((await apiMutation(page, `/api/v1/admin/notifications/${failedNotification.id}/retry`, "POST", { expectedAttempts: 1 }, owner.body.csrfToken!)).status).toBe(200);
  const processRetry = await apiMutation(page, "/api/v1/admin/notifications/process", "POST", { limit: 10, syntheticOutcome: "delivered" }, owner.body.csrfToken!);
  expect(processRetry.status).toBe(200);
  const recoveredQueue = await page.evaluate(async () => await (await fetch("/api/v1/admin/notifications")).json() as { items: Array<{ id: string; state: string; attempts: number }> });
  expect(recoveredQueue.items.find((item) => item.id === failedNotification.id)).toMatchObject({ state: "delivered", attempts: 2 });

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "ความจุและนโยบาย" }).click();
  const uiWeekday = [0, 1, 2, 3, 4, 5, 6].find((day) => day !== weekday && day !== closureWeekday)!;
  await page.getByLabel("วัน").first().selectOption(String(uiWeekday));
  await page.getByLabel("เริ่ม").first().fill("20:00");
  await page.getByLabel("สิ้นสุด").first().fill("23:00");
  await page.getByLabel("ระยะเวลาจอง (นาที)").fill("120");
  await page.getByRole("button", { name: "เพิ่มช่วงเวลาจำลอง" }).click();
  await expect(page.getByRole("status")).toContainText("เพิ่มช่วงเวลาจำลองแล้ว");
  const closureForm = page.locator(".admin-res-schedule-form").filter({ has: page.getByLabel("วันที่") });
  await closureForm.getByLabel("วันที่").fill(futureBangkokDate(144));
  await closureForm.getByRole("button", { name: "เพิ่มวันปิดจำลอง" }).click();
  await expect(page.getByRole("status")).toContainText("เพิ่มวันปิดบริการจำลองแล้ว");

  expect((await login(page, "dev-staff")).status).toBe(201);
  await page.goto("/staff/");
  await expect(page.getByRole("heading", { level: 1, name: "รายการสำรองที่นั่ง" })).toBeVisible();
  await page.getByLabel("วันที่").fill(closureDate);
  const staffReservation = page.getByRole("button", { name: new RegExp(reopenedReceipt.reference) });
  await staffReservation.click();
  await page.getByRole("button", { name: "ยืนยันและจัดที่นั่ง" }).click();
  await expect(page.locator(".staff-detail").getByText("ยืนยันแล้ว")).toBeVisible();
  await page.locator(".staff-arrival-tables input[type=checkbox]").first().check();
  await page.getByRole("button", { name: "กันโต๊ะไว้สำหรับการจอง" }).click();
  await expect(page.locator(".staff-notice")).toContainText("กันโต๊ะไว้แล้ว");
  const heldReservation = await page.evaluate(async (dateFilter) => {
    const body = await (await fetch(`/api/v1/staff/reservations?date=${dateFilter}`)).json() as { items: Array<{ id: string; reference: string }> };
    const reference = document.querySelector(".staff-detail h2")?.textContent;
    return body.items.find((item) => item.reference === reference)?.id;
  }, closureDate);
  expect(heldReservation).toBeTruthy();
  const heldState = await page.evaluate(async (reservationId) => {
    const [optionsResponse, tablesResponse] = await Promise.all([
      fetch(`/api/v1/staff/reservations/${reservationId}/arrival-options`), fetch("/api/v1/staff/tables/cleaning"),
    ]);
    const options = await optionsResponse.json() as { assignedTableIds: string[] };
    const tables = await tablesResponse.json() as { tables: Array<{ id: string; status: string }> };
    return { assignedTableIds: options.assignedTableIds, status: tables.tables.find((table) => table.id === options.assignedTableIds[0])?.status };
  }, heldReservation!);
  expect(heldState.assignedTableIds).toHaveLength(1);
  expect(heldState.status).toBe("reserved");
  await page.getByRole("button", { name: "บันทึกแขกมาถึงและจัดโต๊ะ" }).click();
  await expect(page.locator(".staff-detail").getByText("มาถึงแล้ว")).toBeVisible();
  expect(await (await request.get(`/api/v1/reservations/${reopenedReceipt.statusToken}`)).json()).toMatchObject({ status: "arrived" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await expect(page.locator(".staff-detail")).toBeVisible();
  await expect(page.locator(".staff-detail").getByRole("heading", { name: reopenedReceipt.reference })).toBeVisible();
});

test("waitlist preserves submission order, requires manager exceptions and seats atomically", async ({ page }) => {
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const prefix = `W${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const zone = await apiMutation(page, "/api/v1/admin/zones", "POST", {
    prefix, nameTh: "โซนคิวจำลอง", nameEn: "Synthetic waitlist zone", capacity: 8,
  }, manager.body.csrfToken!);
  expect(zone.status).toBe(201);
  const zoneId = (zone.body as { id: string }).id;
  const firstTable = await apiMutation(page, `/api/v1/admin/zones/${zoneId}/tables`, "POST", {
    tableNumber: 1, capacity: 4, layoutX: 40, layoutY: 40,
  }, manager.body.csrfToken!);
  const secondTable = await apiMutation(page, `/api/v1/admin/zones/${zoneId}/tables`, "POST", {
    tableNumber: 2, capacity: 4, layoutX: 60, layoutY: 40,
  }, manager.body.csrfToken!);
  expect(firstTable.status).toBe(201);
  expect(secondTable.status).toBe(201);

  const staff = await login(page, "dev-staff");
  expect(staff.status).toBe(201);
  const contactRejected = await apiMutation(page, "/api/v1/staff/waitlist", "POST", {
    partySize: 2, preferredZoneId: zoneId, phone: "+66800000000",
  }, staff.body.csrfToken!);
  expect(contactRejected.status).toBe(422);
  const first = await apiMutation(page, "/api/v1/staff/waitlist", "POST", {
    partySize: 2, preferredZoneId: zoneId,
  }, staff.body.csrfToken!);
  const second = await apiMutation(page, "/api/v1/staff/waitlist", "POST", {
    partySize: 3, preferredZoneId: null,
  }, staff.body.csrfToken!);
  expect(first.status).toBe(201);
  expect(second.status).toBe(201);
  const firstId = (first.body as { id: string }).id;
  const secondId = (second.body as { id: string }).id;
  const queue = await page.evaluate(async () => await (await fetch("/api/v1/staff/waitlist")).json() as {
    entries: Array<{ id: string; partySize: number; preferredZoneId: string | null; status: string }>;
  });
  const openEntries = queue.entries.filter((entry) => entry.status === "waiting" || entry.status === "called");
  expect(openEntries.map((entry) => entry.id)).toEqual([firstId, secondId]);
  expect(openEntries[0]).toMatchObject({ partySize: 2, preferredZoneId: zoneId });
  expect(JSON.stringify(openEntries)).not.toMatch(/phone|contactValue|guestName/i);

  const deniedCall = await apiMutation(page, `/api/v1/staff/waitlist/${secondId}/status`, "PATCH", {
    expectedRevision: 1, status: "called",
  }, staff.body.csrfToken!);
  expect(deniedCall.status).toBe(403);
  const managerForCall = await login(page, "dev-manager");
  const missingReason = await apiMutation(page, `/api/v1/staff/waitlist/${secondId}/status`, "PATCH", {
    expectedRevision: 1, status: "called",
  }, managerForCall.body.csrfToken!);
  expect(missingReason.status).toBe(422);
  const authorizedCall = await apiMutation(page, `/api/v1/staff/waitlist/${secondId}/status`, "PATCH", {
    expectedRevision: 1, status: "called", priorityExceptionReason: "Synthetic test priority exception",
  }, managerForCall.body.csrfToken!);
  expect(authorizedCall).toMatchObject({ status: 200, body: { status: "called", revision: 2 } });

  const staffForSeat = await login(page, "dev-staff");
  const staffCannotSeatOutOfOrder = await apiMutation(page, `/api/v1/staff/waitlist/${secondId}/seat`, "POST", {
    expectedRevision: 2, tableIds: [(firstTable.body as { id: string }).id],
  }, staffForSeat.body.csrfToken!);
  expect(staffCannotSeatOutOfOrder.status).toBe(403);
  const managerForSeat = await login(page, "dev-manager");
  const seatedSecond = await apiMutation(page, `/api/v1/staff/waitlist/${secondId}/seat`, "POST", {
    expectedRevision: 2, tableIds: [(secondTable.body as { id: string }).id], priorityExceptionReason: "Synthetic test priority exception",
  }, managerForSeat.body.csrfToken!);
  expect(seatedSecond).toMatchObject({ status: 201, body: { waitlistId: secondId, revision: 3, status: "seated", partySize: 3 } });
  const staffForFirstSeat = await login(page, "dev-staff");
  const seatedFirst = await apiMutation(page, `/api/v1/staff/waitlist/${firstId}/seat`, "POST", {
    expectedRevision: 1, tableIds: [(firstTable.body as { id: string }).id],
  }, staffForFirstSeat.body.csrfToken!);
  expect(seatedFirst).toMatchObject({ status: 201, body: { waitlistId: firstId, revision: 2, status: "seated", partySize: 2 } });

  const sessions = await page.evaluate(async () => await (await fetch("/api/v1/staff/dining-sessions")).json() as {
    sessions: Array<{ id: string; partySize: number; tables: Array<{ displayId: string }> }>;
  });
  const seatedSessionIds = [seatedFirst, seatedSecond].map((result) => (result.body as { diningSessionId: string }).diningSessionId);
  expect(sessions.sessions.filter((session) => seatedSessionIds.includes(session.id)).map((session) => session.partySize).sort()).toEqual([2, 3]);
  const staffForClose = await login(page, "dev-staff");
  for (const sessionId of seatedSessionIds) {
    const closed = await apiMutation(page, `/api/v1/staff/dining-sessions/${sessionId}/close`, "POST", { expectedRevision: 1 }, staffForClose.body.csrfToken!);
    expect(closed.status).toBe(200);
  }
});
