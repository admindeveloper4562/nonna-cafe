import { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminSession, DevelopmentAccount, ReservationArrivalOptions, ReservationStaffRecord, ReservationStaffSummary } from "../../../packages/contracts/src";
import { createDevelopmentSession, endAdminSession, getAdminSession, getDevelopmentAccounts, isLocalDevelopmentBrowser } from "../../../src/client/admin-api";
import { assignStaffReservationTables, getReservationArrivalOptions, getStaffReservation, getStaffReservations, updateStaffReservation } from "../../../src/client/staff-reservation-api";
import { VoucherRedemption } from "./VoucherRedemption";
import { KitchenDisplay } from "./KitchenDisplay";
import { TableCleaning } from "./TableCleaning";
import { FoodFulfillment } from "./FoodFulfillment";
import { BillingDesk } from "./BillingDesk";
import { ServiceDayDesk } from "./ServiceDayDesk";
import { ServiceRequestsDesk } from "./ServiceRequestsDesk";
import { EmployeePinSignIn } from "../../../src/components/EmployeePinSignIn";
import "./staff.css";

type QueueState = "today" | "upcoming" | "pending";
type StaffWorkspace = "reservations" | "vouchers" | "tables" | "kitchen" | "beverages" | "fulfillment" | "billing" | "serviceDay" | "serviceRequests";

function homeWorkspace(session: AdminSession): StaffWorkspace {
  if (session.capabilities.includes("reservations:read") || session.capabilities.includes("*")) return "reservations";
  if (session.capabilities.includes("kitchen:read")) return "kitchen";
  if (session.capabilities.includes("beverage:read")) return "beverages";
  if (session.capabilities.includes("fulfillment:read")) return "fulfillment";
  if (session.capabilities.includes("billing:read")) return "billing";
  if (session.capabilities.includes("service-requests:read")) return "serviceRequests";
  if (session.capabilities.includes("tables:read") || session.capabilities.includes("tables:clean")) return "tables";
  return "vouchers";
}

export function StaffApp() {
  const localDevelopment = isLocalDevelopmentBrowser();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [accounts, setAccounts] = useState<DevelopmentAccount[]>([]);
  const [selectedAccount, setSelectedAccount] = useState("dev-staff");
  const [date, setDate] = useState(bangkokDate(0));
  const [queueState, setQueueState] = useState<QueueState>("today");
  const [activeWorkspace, setActiveWorkspace] = useState<StaffWorkspace>("reservations");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ReservationStaffSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReservationStaffRecord | null>(null);
  const [arrivalOptions, setArrivalOptions] = useState<(ReservationArrivalOptions & { reservationId: string }) | null>(null);
  const [arrivalTableIds, setArrivalTableIds] = useState<string[]>([]);
  const [arrivalOptionsError, setArrivalOptionsError] = useState("");
  const [zoneId, setZoneId] = useState("zone-test-a");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!session?.capabilities.includes("reservations:read") && !session?.capabilities.includes("*")) return;
    try {
      const result = await getStaffReservations(date, queueState === "pending" ? "pending" : undefined);
      setItems(result.items);
      setError("");
    } catch {
      setError("โหลดรายการไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง");
    } finally {
      setLoading(false);
    }
  }, [date, queueState, session]);

  useEffect(() => {
    let active = true;
    void getAdminSession().then((nextSession) => {
      if (active) activateSession(nextSession);
    }).catch(async () => {
      if (!active) return;
      if (!localDevelopment) return;
      try {
        const available = await getDevelopmentAccounts();
        if (active) setAccounts(available.filter((account) => account.role === "staff" || account.role === "manager" || account.role === "owner"));
      } catch {
        if (active) setError("พื้นที่ปฏิบัติงานเปิดได้เฉพาะในเครื่องพัฒนาที่ได้รับอนุญาต");
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [localDevelopment]);

  useEffect(() => {
    if (!session?.capabilities.includes("reservations:read") && !session?.capabilities.includes("*")) return;
    let active = true;
    void getStaffReservations(date, queueState === "pending" ? "pending" : undefined).then((result) => {
      if (active) { setItems(result.items); setError(""); setLoading(false); }
    }).catch(() => {
      if (active) { setError("โหลดรายการไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); setLoading(false); }
    });
    return () => { active = false; };
  }, [date, queueState, session]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    void getStaffReservation(selectedId).then((record) => {
      if (active) { setDetail(record); setZoneId(record.zoneId ?? "zone-test-a"); }
    }).catch(() => { if (active) { setDetail(null); setError("ไม่สามารถเปิดรายละเอียดรายการนี้ได้"); } });
    return () => { active = false; };
  }, [selectedId, items]);

  const arrivalDetailId = detail?.id;
  const arrivalDetailStatus = detail?.status;
  useEffect(() => {
    if (!arrivalDetailId || arrivalDetailStatus !== "confirmed") return;
    let active = true;
    void getReservationArrivalOptions(arrivalDetailId).then((options) => {
      if (active) { setArrivalOptions({ ...options, reservationId: arrivalDetailId }); setArrivalTableIds(options.assignedTableIds); setArrivalOptionsError(""); }
    }).catch(() => {
      if (active) setArrivalOptionsError("โหลดโต๊ะว่างสำหรับรายการนี้ไม่ได้");
    });
    return () => { active = false; };
  }, [arrivalDetailId, arrivalDetailStatus]);

  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return items;
    return items.filter((item) => `${item.reference} ${item.requestedTimeLocal} ${item.partySize}`.toLocaleLowerCase().includes(query));
  }, [items, search]);
  const canWrite = Boolean(session?.capabilities.includes("reservations:write") || session?.capabilities.includes("*"));
  const currentArrivalOptions = arrivalOptions?.reservationId === detail?.id && detail?.status === "confirmed" ? arrivalOptions : null;
  const selectedArrivalTables = currentArrivalOptions?.tables.filter((table) => arrivalTableIds.includes(table.id)) ?? [];
  const arrivalCapacity = selectedArrivalTables.reduce((sum, table) => sum + table.capacity, 0);
  const arrivalPairs = new Set((currentArrivalOptions?.compatiblePairs ?? []).map(({ firstTableId, secondTableId }) => [firstTableId, secondTableId].sort().join("\0")));
  const arrivalCompatible = selectedArrivalTables.every((table, index) => selectedArrivalTables.slice(index + 1).every((other) => arrivalPairs.has([table.id, other.id].sort().join("\0"))));
  const canSeatArrival = Boolean(currentArrivalOptions && selectedArrivalTables.length && arrivalCapacity >= currentArrivalOptions.partySize && arrivalCompatible);
  const assignedTablesMatchSelection = Boolean(!currentArrivalOptions?.assignedTableIds.length ||
    (currentArrivalOptions.assignedTableIds.length === arrivalTableIds.length && currentArrivalOptions.assignedTableIds.every((id) => arrivalTableIds.includes(id))));
  const canArrive = canSeatArrival && assignedTablesMatchSelection;
  const counts = {
    pending: items.filter((item) => item.status === "pending").length,
    confirmed: items.filter((item) => item.status === "confirmed").length,
    arrived: items.filter((item) => item.status === "arrived").length,
  };

  function activateSession(nextSession: AdminSession) {
    setSession(nextSession);
    setActiveWorkspace(homeWorkspace(nextSession));
  }

  async function signIn() {
    setBusy(true); setError("");
    try { activateSession(await createDevelopmentSession(selectedAccount)); }
    catch { setError("เปิดบัญชีตัวอย่างไม่ได้ กรุณาลองอีกครั้ง"); }
    finally { setBusy(false); }
  }

  async function signOut() {
    if (session) await endAdminSession(session.csrfToken).catch(() => undefined);
    setSession(null); setDetail(null); setItems([]); setActiveWorkspace("reservations");
    setAccounts(localDevelopment ? await getDevelopmentAccounts().catch(() => []) : []);
  }

  async function act(action: "confirm" | "decline" | "cancel" | "arrived" | "no_show") {
    if (!session || !detail) return;
    if (action === "arrived" && !canArrive) {
      setError("เลือกโต๊ะว่างที่เข้ากันและมีที่นั่งเพียงพอก่อนบันทึกแขกมาถึง");
      return;
    }
    if (["decline", "cancel", "no_show"].includes(action) && !window.confirm("ยืนยันการเปลี่ยนสถานะรายการนี้หรือไม่?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await updateStaffReservation(detail.id, {
        expectedRevision: detail.revision,
        action,
        reasonCode: ({ confirm: "staff_accepted", decline: "staff_declined", cancel: "staff_cancelled", arrived: "guest_arrived", no_show: "guest_no_show" })[action],
        zoneId: action === "confirm" ? zoneId : null,
        ...(action === "arrived" ? { tableIds: arrivalTableIds } : {}),
      }, session.csrfToken);
      setNotice("บันทึกสถานะจากฐานข้อมูลในเครื่องแล้ว");
      await load();
      setDetail(await getStaffReservation(detail.id).catch(() => null));
    } catch {
      setError("รายการอาจเปลี่ยนหรือความจุเต็มแล้ว โหลดข้อมูลล่าสุดก่อนลองอีกครั้ง");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveTableAssignment() {
    if (!session || !detail || !canSeatArrival) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await assignStaffReservationTables(detail.id, {
        expectedRevision: detail.revision,
        tableIds: arrivalTableIds,
      }, session.csrfToken);
      const [freshDetail, options] = await Promise.all([
        getStaffReservation(detail.id),
        getReservationArrivalOptions(detail.id),
      ]);
      setDetail(freshDetail);
      setArrivalOptions({ ...options, reservationId: detail.id });
      setArrivalTableIds(options.assignedTableIds);
      setNotice(`กันโต๊ะไว้แล้ว · revision ${result.revision}`);
      await load();
    } catch {
      setError("จัดโต๊ะไม่ได้ โต๊ะอาจถูกจองหรือข้อมูลเปลี่ยนแล้ว กรุณาโหลดรายการใหม่");
      await load();
    } finally { setBusy(false); }
  }

  if (loading && !session && !accounts.length) return <main className="staff-loading" role="status">กำลังตรวจสอบบัญชี…</main>;
  if (!session && !localDevelopment) return (
    <main className="staff-signin">
      <section className="staff-signin__card">
        <p className="staff-eyebrow">NONNA · PROTECTED EMPLOYEE ACCESS</p>
        <h1>พื้นที่ทีมงาน</h1>
        <p>เข้าสู่ระบบด้วยรหัสพนักงานและ PIN ที่ผู้จัดการเปิดใช้งานไว้ การยืนยันอีเมลของผู้จัดการไม่ใช่การยืนยันตัวตนหลายปัจจัย</p>
        <EmployeePinSignIn protectedIdentity onAuthenticated={activateSession} />
        {error && <p className="staff-error" role="alert">{error}</p>}
      </section>
    </main>
  );
  if (!session) return (
    <main className="staff-signin">
      <section className="staff-signin__card">
        <p className="staff-eyebrow">NONNA · LOCAL OPERATIONS</p>
        <h1>พื้นที่ทีมงาน</h1>
        <p>เข้าสู่ระบบด้วยรหัสพนักงานและ PIN หรือเลือกบัญชีสังเคราะห์สำหรับทดสอบในเครื่อง</p>
        <EmployeePinSignIn onAuthenticated={activateSession} />
        <label>บัญชีพัฒนา<select value={selectedAccount} onChange={(event) => setSelectedAccount(event.target.value)}>
          {accounts.map((account) => <option key={account.id} value={account.id}>{account.displayName} · {account.role}</option>)}
        </select></label>
        {error && <p className="staff-error" role="alert">{error}</p>}
        <button className="staff-button" disabled={!accounts.length || busy} onClick={() => void signIn()} type="button">{busy ? "กำลังเปิดบัญชี…" : "เข้าสู่ระบบในเครื่อง"}</button>
      </section>
    </main>
  );
  const canOpenWorkspace = session.capabilities.includes("*") || [
    "reservations:read", "vouchers:redeem", "tables:read", "tables:clean", "dining:write", "kitchen:read",
    "beverage:read", "fulfillment:read", "billing:read", "service-requests:read",
  ].some((capability) => session.capabilities.includes(capability));
  if (!canOpenWorkspace) return (
    <main className="staff-app"><section className="staff-empty"><h1>ไม่มีสิทธิ์เข้าถึง</h1><p>บัญชีนี้ไม่ได้รับสิทธิ์ดูรายการสำรองที่นั่ง</p><button className="staff-button staff-button--quiet" onClick={() => void signOut()}>ออกจากระบบ</button></section></main>
  );

  const tabs: { id: QueueState; label: string }[] = [
    { id: "today", label: "วันนี้" },
    { id: "upcoming", label: "วันถัดไป" },
    { id: "pending", label: "รอตรวจสอบ" },
  ];
  return (
    <main className="staff-app">
      <a className="staff-skip" href="#staff-main">ข้ามไปยังรายการ</a>
      <header className="staff-topbar">
        <a href="/staff/" className="staff-brand"><span className="staff-brand__seal">น</span><span><b>NONNA</b><small>พื้นที่ปฏิบัติงาน</small></span></a>
        <div className="staff-topbar__right"><span className="staff-local-tag">{localDevelopment ? "LOCAL · SYNTHETIC" : "PROTECTED SESSION"}</span><span className="staff-user"><b>{session.user.displayName}</b><small>{session.user.role}</small></span>{session.capabilities.includes("service-requests:read") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "serviceRequests"} onClick={() => setActiveWorkspace(activeWorkspace === "serviceRequests" ? homeWorkspace(session) : "serviceRequests")}>คำขอที่โต๊ะ</button>}{session.capabilities.includes("vouchers:redeem") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "vouchers"} onClick={() => setActiveWorkspace(activeWorkspace === "vouchers" ? homeWorkspace(session) : "vouchers")}>ตรวจสอบวอเชอร์</button>}{session.capabilities.includes("billing:read") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "billing"} onClick={() => setActiveWorkspace(activeWorkspace === "billing" ? homeWorkspace(session) : "billing")}>ใบแจ้งยอด</button>}{session.capabilities.includes("service-days:manage") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "serviceDay"} onClick={() => setActiveWorkspace(activeWorkspace === "serviceDay" ? homeWorkspace(session) : "serviceDay")}>วันบริการ</button>}{(session.capabilities.includes("tables:read") || session.capabilities.includes("tables:clean") || session.capabilities.includes("dining:write") || session.capabilities.includes("*")) && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "tables"} onClick={() => setActiveWorkspace(activeWorkspace === "tables" ? homeWorkspace(session) : "tables")}>โต๊ะและการทำความสะอาด</button>}{session.capabilities.includes("kitchen:read") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "kitchen"} onClick={() => setActiveWorkspace(activeWorkspace === "kitchen" ? homeWorkspace(session) : "kitchen")}>คิวครัวอาหาร</button>}{session.capabilities.includes("beverage:read") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "beverages"} onClick={() => setActiveWorkspace(activeWorkspace === "beverages" ? homeWorkspace(session) : "beverages")}>คิวเครื่องดื่ม</button>}{session.capabilities.includes("fulfillment:read") && <button className="staff-button staff-button--quiet" type="button" aria-pressed={activeWorkspace === "fulfillment"} onClick={() => setActiveWorkspace(activeWorkspace === "fulfillment" ? homeWorkspace(session) : "fulfillment")}>คิวนำส่งอาหาร</button>}<button className="staff-button staff-button--quiet" type="button" onClick={() => void signOut()}>ออกจากระบบ</button></div>
      </header>
      {activeWorkspace === "serviceDay" ? <ServiceDayDesk session={session} /> : activeWorkspace === "serviceRequests" ? <ServiceRequestsDesk session={session} /> : activeWorkspace === "billing" ? <BillingDesk session={session} /> : activeWorkspace === "kitchen" ? <KitchenDisplay session={session} protectedActual={!localDevelopment} /> : activeWorkspace === "beverages" ? <KitchenDisplay session={session} station="beverage" protectedActual={!localDevelopment} /> : activeWorkspace === "fulfillment" ? <FoodFulfillment session={session} scope={localDevelopment ? "synthetic" : "protected_actual"} /> : activeWorkspace === "vouchers" ? <VoucherRedemption session={session} /> : activeWorkspace === "tables" ? <TableCleaning session={session} scope={localDevelopment ? "synthetic" : "protected_actual"} /> : <>
      <div id="staff-main" className="staff-layout">
        <section className="staff-queue" aria-labelledby="staff-title">
          <div className="staff-heading">
            <div><p className="staff-eyebrow">SHIFT DESK · {date}</p><h1 id="staff-title">รายการสำรองที่นั่ง</h1></div>
            <label className="staff-date">วันที่<input type="date" value={date} onChange={(event) => { setDate(event.target.value); setQueueState("today"); }} /></label>
          </div>
          <nav className="staff-tabs" aria-label="มุมมองรายการ">
            {tabs.map((tab) => <button key={tab.id} type="button" className={queueState === tab.id ? "is-active" : ""} aria-current={queueState === tab.id ? "page" : undefined} onClick={() => {
              setQueueState(tab.id); setDate(bangkokDate(tab.id === "upcoming" ? 1 : 0));
            }}>{tab.label}{tab.id === "pending" && counts.pending > 0 ? <span>{counts.pending}</span> : null}</button>)}
          </nav>
          <div className="staff-shift-summary" aria-label="สรุปข้อมูลจากฐานข้อมูลในเครื่อง">
            <div><b>{items.length}</b><span>รายการในวันที่เลือก</span></div><div><b>{counts.pending}</b><span>รอตรวจสอบ</span></div><div><b>{counts.confirmed}</b><span>ยืนยันแล้ว</span></div><div><b>{counts.arrived}</b><span>มาถึงแล้ว</span></div>
          </div>
          <div className="staff-list-toolbar"><label htmlFor="staff-search">ค้นหาด้วยรหัส เวลา หรือจำนวนผู้เข้าร่วม</label><input id="staff-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          {error && <p role="alert" className="staff-error">{error}</p>}
          {notice && <p role="status" className="staff-notice">{notice}</p>}
          {loading ? <p role="status" className="staff-empty">กำลังโหลดรายการ…</p> : visibleItems.length ? <div className="staff-list" aria-label="รายการสำรองที่นั่ง">
            {visibleItems.map((item) => <button key={item.id} type="button" className={`staff-list-row${selectedId === item.id ? " is-selected" : ""}`} aria-pressed={selectedId === item.id} onClick={() => { setDetail(null); setSelectedId(item.id); }}>
              <span className="staff-list-row__time">{item.requestedTimeLocal}</span><span className="staff-list-row__main"><b>{item.reference}</b><small>{item.partySize} คน · {item.zoneNameTh ?? "ยังไม่จัดโซน"}</small></span><span className={`staff-state staff-state--${item.status}`}>{statusLabel(item.status)}</span>
            </button>)}
          </div> : <p className="staff-empty">ไม่มีรายการในวันที่และตัวกรองนี้</p>}
        </section>

        <aside className="staff-detail" aria-labelledby="staff-detail-title">
          {detail ? <>
            <p className="staff-eyebrow">รายละเอียดคำขอ · {detail.revision}</p>
            <h2 id="staff-detail-title">{detail.reference}</h2>
            <span className={`staff-state staff-state--${detail.status}`}>{statusLabel(detail.status)}</span>
            <dl><div><dt>วันและเวลา</dt><dd>{detail.businessDate} · {detail.requestedTimeLocal}</dd></div><div><dt>จำนวน</dt><dd>{detail.partySize} คน</dd></div><div><dt>ผู้ติดต่อ</dt><dd>{detail.guestName}</dd></div><div><dt>ช่องทาง</dt><dd>{detail.contactType}: <a href={detail.contactType === "phone" ? `tel:${detail.contactValue}` : `mailto:${detail.contactValue}`}>{detail.contactValue}</a></dd></div><div><dt>คำขอเพิ่มเติม</dt><dd>{detail.specialRequest || "ไม่มี"}</dd></div><div><dt>ที่นั่ง</dt><dd>{detail.zoneNameTh ?? "ยังไม่จัดโซน"}</dd></div></dl>
            {canWrite && detail.status === "pending" && <div className="staff-actions"><label>โซนจำลอง<select value={zoneId} onChange={(event) => setZoneId(event.target.value)}><option value="zone-test-a">โซนตัวอย่าง A · 4 คน</option><option value="zone-test-b">โซนตัวอย่าง B · 6 คน</option></select></label><button className="staff-button" disabled={busy} onClick={() => void act("confirm")}>ยืนยันและจัดที่นั่ง</button><button className="staff-button staff-button--quiet" disabled={busy} onClick={() => void act("decline")}>ปฏิเสธคำขอ</button></div>}
            {canWrite && detail.status === "confirmed" && <div className="staff-actions">
              <fieldset className="staff-arrival-tables"><legend>โต๊ะว่างหรือโต๊ะที่จัดไว้ · โซน {detail.zoneNameTh ?? "ที่จองไว้"}</legend>
                {arrivalOptionsError ? <p role="alert">{arrivalOptionsError}</p> : currentArrivalOptions?.tables.length ? currentArrivalOptions.tables.map((table) => <label key={table.id}>
                  <input type="checkbox" checked={arrivalTableIds.includes(table.id)} onChange={(event) => setArrivalTableIds((ids) => event.target.checked ? [...ids, table.id] : ids.filter((id) => id !== table.id))} />
                  {table.displayId} · {table.capacity} ที่นั่ง
                </label>) : <p>{currentArrivalOptions ? "ไม่มีโต๊ะว่างในโซนที่จอง" : "กำลังโหลดโต๊ะว่าง…"}</p>}
                {currentArrivalOptions && <p aria-live="polite">เลือก {selectedArrivalTables.length} โต๊ะ · {arrivalCapacity}/{currentArrivalOptions.partySize} ที่นั่ง{!arrivalCompatible && selectedArrivalTables.length > 1 ? " · โต๊ะที่เลือกยังเข้ากันไม่ได้" : ""}{currentArrivalOptions.assignedTableIds.length ? ` · โต๊ะถูกกันไว้แล้ว${assignedTablesMatchSelection ? "" : " · บันทึกการปรับโต๊ะก่อนแขกมาถึง"}` : " · กันโต๊ะล่วงหน้าหรือเลือกตอนแขกมาถึง"}</p>}
              </fieldset>
              <button className="staff-button staff-button--quiet" disabled={busy || !canSeatArrival} onClick={() => void saveTableAssignment()}>{currentArrivalOptions?.assignedTableIds.length ? "ปรับโต๊ะที่กันไว้" : "กันโต๊ะไว้สำหรับการจอง"}</button>
              <button className="staff-button" disabled={busy || !canArrive} onClick={() => void act("arrived")}>บันทึกแขกมาถึงและจัดโต๊ะ</button>
              <button className="staff-button staff-button--quiet" disabled={busy} onClick={() => void act("cancel")}>ยกเลิก</button>
              <button className="staff-button staff-button--danger" disabled={busy} onClick={() => void act("no_show")}>บันทึกไม่มาตามนัด</button>
            </div>}
          </> : <div className="staff-detail__empty"><p className="staff-eyebrow">NONNA · SHIFT</p><h2 id="staff-detail-title">เลือกรายการเพื่อดูรายละเอียด</h2><p>ข้อมูลติดต่อจะแสดงเมื่อเปิดรายการที่ได้รับอนุญาตเท่านั้น</p></div>}
        </aside>
      </div>
      </>}
      <footer className="staff-footer">ข้อมูลจำลองในเครื่อง · ไม่ใช่รายการจองจากร้านจริง</footer>
    </main>
  );
}

function bangkokDate(days: number) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function statusLabel(status: string) {
  return ({ pending: "รอยืนยัน", confirmed: "ยืนยันแล้ว", declined: "ปฏิเสธ", cancelled: "ยกเลิก", expired: "หมดอายุ", arrived: "มาถึงแล้ว", no_show: "ไม่มาตามนัด" })[status] ?? status;
}
