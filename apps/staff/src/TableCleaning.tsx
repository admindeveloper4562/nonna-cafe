import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { AdminSession, GuestOrderInput, PublicMenuItem, StaffDiningSessions, StaffTableOperations, WaitlistEntry } from "../../../packages/contracts/src";
import { fetchAllPublicMenu } from "../../../src/client/public-api";
import { addStaffWaitlist, closeStaffDiningSession, createWalkInDiningSession, getProtectedActualTableOperations, getStaffDiningSessions, getStaffTableOperations, getStaffWaitlist, moveStaffDiningSession, seatStaffWaitlistEntry, submitStaffDiningOrder, updateProtectedActualTableStatus, updateStaffTableStatus, updateStaffWaitlist } from "../../../src/client/zone-layout-api";
import { notifyStaffWhenOffScreen, requestStaffNotificationPermission, staffNotificationPermission, type StaffNotificationPermission } from "./staff-notifications";

function floorPoint(table: StaffTableOperations["tables"][number]) {
  return { x: Math.max(8, Math.min(92, table.layoutX)), y: Math.max(10, Math.min(90, table.layoutY)) };
}

function hasFloorCollisions(tables: StaffTableOperations["tables"]) {
  return tables.some((table, index) => tables.slice(index + 1).some((other) => {
    const point = floorPoint(table);
    const otherPoint = floorPoint(other);
    return Math.abs(point.x - otherPoint.x) < 16 && Math.abs(point.y - otherPoint.y) < 20;
  }));
}

export function TableCleaning({ session, scope = "synthetic" }: { session: AdminSession; scope?: "synthetic" | "protected_actual" }) {
  const [tables, setTables] = useState<StaffTableOperations["tables"]>([]);
  const [sessions, setSessions] = useState<StaffDiningSessions["sessions"]>([]);
  const [orderMenu, setOrderMenu] = useState<PublicMenuItem[]>([]);
  const [orderMenuError, setOrderMenuError] = useState(false);
  const [orderMenuRetry, setOrderMenuRetry] = useState(0);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [queueSignal, setQueueSignal] = useState("");
  const [notificationPermission, setNotificationPermission] = useState<StaffNotificationPermission>(() => staffNotificationPermission());
  const [notificationNotice, setNotificationNotice] = useState("");
  const isMounted = useRef(false);
  const previousNeedsCleaning = useRef<Set<string> | null>(null);
  const canReadDining = session.capabilities.includes("dining:read") || session.capabilities.includes("*");
  const canManageDining = session.capabilities.includes("dining:write") || session.capabilities.includes("*");
  const canClean = session.capabilities.includes("tables:clean") || session.capabilities.includes("*");
  const canManage = session.capabilities.includes("tables:manage") || session.capabilities.includes("*");
  const protectedActual = scope === "protected_actual";

  const load = useCallback(async () => {
    try {
      if (protectedActual) {
        const operations = await getProtectedActualTableOperations();
        if (!isMounted.current) return;
        const pending = operations.tables.filter((table) => table.status === "needs_cleaning");
        const previous = previousNeedsCleaning.current;
        if (previous) {
          const arrived = pending.filter((table) => !previous.has(table.id)).map((table) => table.displayId);
          setQueueSignal(arrived.length ? `แจ้งเตือนงานใหม่: ${arrived.join(", ")} รอทำความสะอาด` : "");
          if (arrived.length) notifyStaffWhenOffScreen("cleaning");
        }
        previousNeedsCleaning.current = new Set(pending.map((table) => table.id));
        setTables(operations.tables); setSessions([]); setWaitlist([]); setError("");
        return;
      }
      const [operations, dining] = await Promise.all([
        getStaffTableOperations(),
        canReadDining ? getStaffDiningSessions() : Promise.resolve({ sessions: [] as StaffDiningSessions["sessions"] }),
      ]);
      const queue = canReadDining ? await getStaffWaitlist() : { entries: [] as WaitlistEntry[] };
      if (!isMounted.current) return;
      const pending = operations.tables.filter((table) => table.status === "needs_cleaning");
      const previous = previousNeedsCleaning.current;
      if (previous) {
        const arrived = pending.filter((table) => !previous.has(table.id)).map((table) => table.displayId);
        setQueueSignal(arrived.length ? `แจ้งเตือนงานใหม่: ${arrived.join(", ")} รอทำความสะอาด` : "");
        if (arrived.length) notifyStaffWhenOffScreen("cleaning");
      }
      previousNeedsCleaning.current = new Set(pending.map((table) => table.id));
      setTables(operations.tables); setSessions(dining.sessions); setWaitlist(queue.entries); setError("");
    }
    catch { if (isMounted.current) setError("โหลดสถานะโต๊ะไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { if (isMounted.current) setLoading(false); }
  }, [canReadDining, protectedActual]);

  useEffect(() => {
    if (!canManageDining || protectedActual) return;
    let active = true;
    void fetchAllPublicMenu("th-TH").then((menu) => {
      if (active) { setOrderMenu(menu.items); setOrderMenuError(false); }
    }).catch(() => { if (active) setOrderMenuError(true); });
    return () => { active = false; };
  }, [canManageDining, orderMenuRetry, protectedActual]);

  useEffect(() => {
    isMounted.current = true;
    let timer = 0;
    const refreshWhenAvailable = () => {
      if (!isMounted.current) return;
      const visible = document.visibilityState === "visible";
      if (visible || staffNotificationPermission() === "granted") void load();
      timer = window.setTimeout(refreshWhenAvailable, visible ? 30_000 : 60_000);
    };
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void load(); };
    refreshWhenAvailable();
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      isMounted.current = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [load]);

  async function enableOffScreenNotifications() {
    const permission = await requestStaffNotificationPermission();
    setNotificationPermission(permission);
    setNotificationNotice(permission === "granted" ? "เปิดการแจ้งเตือนของเบราว์เซอร์แล้ว · ต้องเปิดหน้าคิวทิ้งไว้" :
      permission === "denied" ? "เบราว์เซอร์ปิดการแจ้งเตือนไว้ · เปลี่ยนสิทธิ์ได้ในการตั้งค่าเบราว์เซอร์" :
        permission === "unsupported" ? "เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน" : "ยังไม่ได้อนุญาตการแจ้งเตือน");
  }

  async function changeStatus(id: string, revision: number, nextStatus: string, reasonCode: string) {
    setBusyId(id); setError(""); setNotice("");
    try {
      const update = protectedActual ? updateProtectedActualTableStatus : updateStaffTableStatus;
      await update(id, { expectedRevision: revision, nextStatus, reasonCode }, session.csrfToken);
      setNotice(protectedActual ? "บันทึกสถานะโต๊ะแล้ว" : "บันทึกสถานะโต๊ะในฐานข้อมูลตัวอย่างแล้ว");
      await load();
    } catch { setError("สถานะโต๊ะเปลี่ยนแล้วหรือไม่มีสิทธิ์ กรุณาโหลดข้อมูลล่าสุด"); await load(); }
    finally { setBusyId(""); }
  }

  async function openWalkIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusyId("session"); setError(""); setNotice("");
    try {
      const result = await createWalkInDiningSession({ partySize: Number(form.get("partySize")), tableIds: form.getAll("tableIds").map(String) }, session.csrfToken);
      setNotice(`เปิดเซสชันตัวอย่างแล้ว · ผู้มาใช้บริการ ${result.partySize} คน · ${result.tableCount} โต๊ะ`);
      element.reset();
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "เปิดเซสชันไม่ได้"); await load(); }
    finally { setBusyId(""); }
  }

  async function addWaitingParty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusyId("waitlist"); setError(""); setNotice("");
    try {
      await addStaffWaitlist({ partySize: Number(form.get("partySize")), preferredZoneId: String(form.get("preferredZoneId") || "") || null }, session.csrfToken);
      element.reset(); setNotice("เพิ่มผู้รอในคิวตามลำดับเวลาแล้ว"); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "เพิ่มผู้รอไม่ได้"); await load(); }
    finally { setBusyId(""); }
  }

  async function updateWaitingParty(event: FormEvent<HTMLFormElement>, entry: WaitlistEntry, status: "waiting" | "called" | "cancelled" | "no_show") {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const priorityExceptionReason = String(form.get("priorityExceptionReason") || "").trim();
    setBusyId(entry.id); setError(""); setNotice("");
    try {
      await updateStaffWaitlist(entry.id, { expectedRevision: entry.revision, status,
        ...(priorityExceptionReason ? { priorityExceptionReason } : {}) }, session.csrfToken);
      setNotice(status === "called" ? "เรียกผู้รอตามคิวแล้ว" : status === "cancelled" ? "นำออกจากคิวแล้ว" : status === "no_show" ? "บันทึกว่าไม่อยู่แล้ว" : "ส่งกลับเข้าคิวแล้ว");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "เปลี่ยนสถานะคิวไม่ได้"); await load(); }
    finally { setBusyId(""); }
  }

  async function seatWaitingParty(event: FormEvent<HTMLFormElement>, entry: WaitlistEntry) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const priorityExceptionReason = String(form.get("priorityExceptionReason") || "").trim();
    setBusyId(entry.id); setError(""); setNotice("");
    try {
      const result = await seatStaffWaitlistEntry(entry.id, { expectedRevision: entry.revision,
        tableIds: form.getAll("tableIds").map(String), ...(priorityExceptionReason ? { priorityExceptionReason } : {}) }, session.csrfToken);
      setNotice(`จัดที่นั่งจากคิวแล้ว · ${result.partySize} คน · ${result.tableCount} โต๊ะ`); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "จัดที่นั่งจากคิวไม่ได้"); await load(); }
    finally { setBusyId(""); }
  }

  async function moveSession(event: FormEvent<HTMLFormElement>, active: StaffDiningSessions["sessions"][number]) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusyId(active.id); setError(""); setNotice("");
    try {
      await moveStaffDiningSession(active.id, { expectedRevision: active.revision, tableIds: form.getAll("tableIds").map(String) }, session.csrfToken);
      setNotice("ย้ายทั้งกลุ่มแล้ว โดยคงเซสชันเดิมไว้ โต๊ะเดิมถูกส่งเข้าคิวทำความสะอาด");
      element.reset();
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ย้ายกลุ่มไม่ได้"); await load(); }
    finally { setBusyId(""); }
  }

  async function closeSession(active: StaffDiningSessions["sessions"][number]) {
    if (!window.confirm("ยืนยันว่าแขกออกจากโต๊ะแล้วหรือไม่? โต๊ะจะเข้าสู่คิวทำความสะอาด")) return;
    setBusyId(active.id); setError(""); setNotice("");
    try {
      const result = await closeStaffDiningSession(active.id, { expectedRevision: active.revision }, session.csrfToken);
      setNotice(`บันทึกแขกออกแล้ว · โต๊ะ ${result.cleaningTableCount} โต๊ะรอทำความสะอาด`);
      await load();
    } catch { setError("ปิดเซสชันไม่ได้ สถานะอาจเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด"); await load(); }
    finally { setBusyId(""); }
  }

  const availableTables = tables.filter((table) => table.status === "available");
  const preferredZones = Array.from(new Map(tables.map((table) => [table.zoneId, table.zoneName])).entries());
  const openWaitlist = waitlist.filter((entry) => entry.status === "waiting" || entry.status === "called");
  const mayOverridePriority = session.user.role === "owner" || session.user.role === "manager";
  const floorZones = useMemo(() => {
    const zones = new Map<string, { zoneId: string; zoneName: string; tables: StaffTableOperations["tables"] }>();
    for (const table of tables) {
      const zone = zones.get(table.zoneId) ?? { zoneId: table.zoneId, zoneName: table.zoneName, tables: [] };
      zone.tables.push(table);
      zones.set(table.zoneId, zone);
    }
    return Array.from(zones.values(), (zone) => ({ ...zone, collisions: hasFloorCollisions(zone.tables) }));
  }, [tables]);

  return <section className="staff-table-operations" aria-labelledby="table-operations-title">
    <header className="staff-heading"><div><p className="staff-eyebrow">{protectedActual ? "TABLE TURNOVER · PROTECTED ACTUAL" : "TABLE TURNOVER · LOCAL SYNTHETIC"}</p><h1 id="table-operations-title">โต๊ะและการทำความสะอาด</h1></div><div className="staff-table-operations__controls">
      <button className="staff-button staff-button--quiet" type="button" disabled={notificationPermission !== "default"} aria-pressed={notificationPermission === "granted"} onClick={() => void enableOffScreenNotifications()}>
        {notificationPermission === "granted" ? "เปิดการแจ้งเตือนนอกจอแล้ว" : notificationPermission === "denied" ? "อนุญาตแจ้งเตือนในการตั้งค่าเบราว์เซอร์" : notificationPermission === "unsupported" ? "เบราว์เซอร์ไม่รองรับการแจ้งเตือน" : "เปิดการแจ้งเตือนเมื่อลดหน้าต่าง"}
      </button>
      <button className="staff-button staff-button--quiet" type="button" onClick={() => void load()}>โหลดสถานะล่าสุด</button>
    </div></header>
    {notificationNotice && <p role="status" className="staff-notice">{notificationNotice}</p>}
    <p className="staff-table-operations__notification-limit">การแจ้งเตือนนอกจอเป็นแบบ best-effort; เปิดหน้านี้ค้างไว้ และระบบปฏิบัติการอาจพักแท็บเบื้องหลัง</p>
    <p>{protectedActual ? "สถานะการรับแขกและชำระเงินเปลี่ยนผ่านขั้นตอนที่เกี่ยวข้องเท่านั้น · รายการนี้จัดการเฉพาะการทำความสะอาดและการปิดโต๊ะชั่วคราว" : "สถานะการรับแขกและชำระเงินจะเปลี่ยนผ่านขั้นตอนที่เกี่ยวข้องเท่านั้น"}</p>
    <p className="staff-notice" role="status" aria-live="polite" aria-atomic="true">
      คิวทำความสะอาด: {tables.filter((table) => table.status === "needs_cleaning").length} โต๊ะรอเริ่ม · {tables.filter((table) => table.status === "cleaning").length} โต๊ะกำลังทำความสะอาด
      {queueSignal && <> · {queueSignal}</>}
    </p>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="staff-notice" role="status">{notice}</p>}
    {!loading && tables.length > 0 && <section className="staff-floor-maps" aria-labelledby="staff-floor-maps-title">
      <h2 id="staff-floor-maps-title">ผังตำแหน่งโต๊ะ</h2>
      <p>แตะตำแหน่งโต๊ะ หรือใช้ Tab แล้วกด Enter/Space เพื่อไฮไลต์ในรายการด้านล่าง</p>
      {floorZones.map((zone, index) => <section className="staff-floor-zone" key={zone.zoneId} aria-labelledby={"staff-floor-zone-" + index}>
        <h3 id={"staff-floor-zone-" + index}>{zone.zoneName}</h3>
        {zone.collisions ? <p className="staff-floor-fallback" role="status">ตำแหน่งโต๊ะทับกันหรือใกล้กันเกินไป จึงใช้รายการโต๊ะด้านล่างแทนผัง</p> : <div className="staff-floor-map-scroll"><div className="staff-floor-map" role="group" aria-label={"ผังโต๊ะ " + zone.zoneName}>
          {zone.tables.map((table) => {
            const position = floorPoint(table);
            return <button key={table.id} type="button" className={"staff-floor-table staff-floor-table--" + table.status + (selectedTableId === table.id ? " is-selected" : "")} style={{ left: position.x + "%", top: position.y + "%" }} aria-label={table.displayId + " · " + table.capacity + " ที่นั่ง · " + tableStatusLabel(table.status) + " · ไฮไลต์ในรายการ"} aria-pressed={selectedTableId === table.id} aria-controls={"staff-table-record-" + table.id} onClick={() => setSelectedTableId(table.id)}><strong>{table.displayId}</strong><small>{tableStatusLabel(table.status)}</small></button>;
          })}
        </div></div>}
      </section>)}
    </section>}
    {!protectedActual && canManageDining && <section className="staff-table-seating" aria-labelledby="walk-in-title">
      <h2 id="walk-in-title">จัดที่นั่งลูกค้าเดินเข้า</h2>
      <p>บันทึกเฉพาะจำนวนผู้มาใช้บริการและโต๊ะ ไม่มีข้อมูลติดต่อ</p>
      <form onSubmit={(event) => void openWalkIn(event)}>
        <label>จำนวนผู้มาใช้บริการ<input name="partySize" type="number" min="1" max="100" defaultValue="1" required /></label>
        <fieldset><legend>เลือกโต๊ะว่าง · เลือกหลายโต๊ะได้เฉพาะคู่ที่ตั้งค่าไว้</legend>
          {availableTables.length ? availableTables.map((table) => <label key={table.id}><input type="checkbox" name="tableIds" value={table.id} />{table.displayId} · {table.capacity} ที่นั่ง · {table.zoneName}</label>) : <span>ไม่มีโต๊ะว่างในข้อมูลตัวอย่าง</span>}
        </fieldset>
        <button className="staff-button" type="submit" disabled={!availableTables.length || busyId === "session"}>จัดที่นั่งและเปิดเซสชัน</button>
      </form>
    </section>}
    {!protectedActual && canReadDining && <section className="staff-table-seating" aria-labelledby="waitlist-title">
      <h2 id="waitlist-title">คิวรอรับโต๊ะ</h2>
      <p>จัดคิวตามเวลาเข้าคิว ไม่มีการเก็บชื่อหรือเบอร์ติดต่อ โซนที่ต้องการเป็นเพียงความชอบ ไม่รับประกันว่าจะได้โต๊ะในโซนนั้น</p>
      {canManageDining && <form onSubmit={(event) => void addWaitingParty(event)}>
        <label>จำนวนผู้รอ<input name="partySize" type="number" min="1" max="100" defaultValue="1" required /></label>
        <label>โซนที่ต้องการ · ไม่บังคับ<select name="preferredZoneId" defaultValue=""><option value="">ไม่ระบุ</option>{preferredZones.map(([zoneId, zoneName]) => <option value={zoneId} key={zoneId}>{zoneName}</option>)}</select></label>
        <button className="staff-button" type="submit" disabled={busyId === "waitlist"}>เพิ่มเข้าคิวตามเวลา</button>
      </form>}
      {openWaitlist.length ? <ul className="staff-table-list" aria-label="ผู้รอรับโต๊ะเรียงตามเวลา">
        {openWaitlist.map((entry, index) => {
          const isFirst = index === 0;
          return <li key={entry.id}><article className="staff-table-card">
            <div className="staff-table-card__heading"><div><p className="staff-eyebrow">ลำดับ FIFO {index + 1} · เข้าคิว {new Date(entry.createdAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</p><h3>{entry.partySize} คน</h3>
              <p>{entry.preferredZoneName ? `ต้องการ ${entry.preferredZoneName} · ตามความพร้อม` : "ไม่ระบุโซน"}</p></div><span className={`staff-state staff-state--${entry.status}`}>{entry.status === "called" ? "เรียกแล้ว" : "กำลังรอ"}</span></div>
            {canManageDining && <div className="staff-table-card__actions">
              {entry.status === "waiting" && <form onSubmit={(event) => void updateWaitingParty(event, entry, "called")}>
                {!isFirst && mayOverridePriority && <label>เหตุผลยกเว้นลำดับ · ต้องระบุ<input name="priorityExceptionReason" maxLength={300} required /></label>}
                <button className="staff-button" type="submit" disabled={busyId === entry.id || (!isFirst && !mayOverridePriority)}>เรียกคิว</button>
              </form>}
              {entry.status === "called" && <form onSubmit={(event) => void updateWaitingParty(event, entry, "waiting")}><button className="staff-button staff-button--quiet" type="submit" disabled={busyId === entry.id}>ส่งกลับไปคิวรอ</button></form>}
              <form onSubmit={(event) => void updateWaitingParty(event, entry, "cancelled")}><button className="staff-button staff-button--quiet" type="submit" disabled={busyId === entry.id}>นำออกจากคิว</button></form>
              <form onSubmit={(event) => void updateWaitingParty(event, entry, "no_show")}><button className="staff-button staff-button--quiet" type="submit" disabled={busyId === entry.id}>บันทึกว่าไม่อยู่</button></form>
              <form onSubmit={(event) => void seatWaitingParty(event, entry)}>
                {!isFirst && mayOverridePriority && <label>เหตุผลยกเว้นลำดับ · ต้องระบุ<input name="priorityExceptionReason" maxLength={300} required /></label>}
                <fieldset><legend>เลือกโต๊ะว่าง · เลือกหลายโต๊ะได้เฉพาะคู่ที่ตั้งค่าไว้</legend>
                  {availableTables.length ? availableTables.map((table) => <label key={table.id}><input type="checkbox" name="tableIds" value={table.id} />{table.displayId} · {table.capacity} ที่นั่ง · {table.zoneName}</label>) : <span>ไม่มีโต๊ะว่างในข้อมูลตัวอย่าง</span>}
                </fieldset>
                <button className="staff-button" type="submit" disabled={!availableTables.length || busyId === entry.id || (!isFirst && !mayOverridePriority)}>จัดโต๊ะและนำออกจากคิว</button>
              </form>
            </div>}
          </article></li>;
        })}
      </ul> : <p className="staff-empty">ไม่มีผู้รอรับโต๊ะ</p>}
    </section>}
    {!protectedActual && canManageDining && <section className="staff-active-sessions" aria-labelledby="active-session-title">
      <h2 id="active-session-title">เซสชันที่กำลังให้บริการ</h2>
      {sessions.length ? <div className="staff-table-grid">{sessions.map((active) => <article className="staff-table-card" key={active.id}>
        <div className="staff-table-card__heading"><div><p className="staff-eyebrow">SESSION · {active.openedAt}</p><h3>{active.partySize} คน</h3></div><span className="staff-state staff-state--occupied">กำลังใช้บริการ</span></div>
        <p>{active.tables.map((table) => `${table.displayId} · ${table.zoneName}`).join(" / ")}</p>
        <ManualStaffOrder sessionId={active.id} csrfToken={session.csrfToken} menuItems={orderMenu} menuLoadFailed={orderMenuError}
          onRetryMenu={() => setOrderMenuRetry((attempt) => attempt + 1)} />
        <form className="staff-session-move" onSubmit={(event) => void moveSession(event, active)}>
          <fieldset><legend>ย้ายทั้งกลุ่มไปยังโต๊ะว่างที่เข้ากันได้</legend>
            {availableTables.length ? availableTables.map((table) => <label key={table.id}><input type="checkbox" name="tableIds" value={table.id} />{table.displayId} · {table.capacity} ที่นั่ง · {table.zoneName}</label>) : <span>ไม่มีโต๊ะว่าง</span>}
          </fieldset>
          <button className="staff-button staff-button--quiet" type="submit" disabled={!availableTables.length || busyId === active.id}>ย้ายเซสชันทั้งหมด</button>
        </form>
        <button className="staff-button" type="button" disabled={busyId === active.id} onClick={() => void closeSession(active)}>บันทึกว่าแขกออกแล้ว · ส่งทำความสะอาด</button>
      </article>)}</div> : <p className="staff-empty">ยังไม่มีเซสชันตัวอย่างที่เปิดอยู่</p>}
    </section>}
    {loading ? <p className="staff-empty" role="status">กำลังโหลดโต๊ะ…</p> : tables.length ? <section className="staff-table-list-section" aria-labelledby="staff-table-list-title">
      <h2 id="staff-table-list-title">รายการโต๊ะและสถานะ</h2>
      <ul className="staff-table-list" aria-label="รายการโต๊ะและการดำเนินการ">
      {tables.map((table) => <li id={"staff-table-record-" + table.id} data-selected={selectedTableId === table.id ? "true" : undefined} key={table.id}><article className="staff-table-card">
        <div className="staff-table-card__heading"><div><p className="staff-eyebrow">{table.zoneName}</p><h3>{table.displayId}</h3></div><span className={"staff-state staff-state--" + table.status}>{tableStatusLabel(table.status)}</span></div>
        <div className="staff-table-card__actions">
          {canClean && table.status === "available" && <button className="staff-button staff-button--quiet" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "needs_cleaning", "table_marked_dirty")}>ระบุว่าต้องทำความสะอาด</button>}
          {canClean && table.status === "needs_cleaning" && <button className="staff-button" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "cleaning", "cleaning_started")}>เริ่มทำความสะอาด</button>}
          {canClean && table.status === "cleaning" && <button className="staff-button" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "available", "cleaning_completed")}>ยืนยันทำความสะอาดเสร็จ</button>}
          {canManage && table.status === "available" && <button className="staff-button staff-button--danger" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "unavailable", "temporary_closure")}>ปิดโต๊ะชั่วคราว</button>}
          {canManage && table.status === "unavailable" && <button className="staff-button" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "available", "reopened")}>เปิดโต๊ะอีกครั้ง</button>}
        </div>
      </article></li>)}
      </ul>
    </section> : <p className="staff-empty">{protectedActual ? "ไม่พบโต๊ะจริงที่พร้อมแสดงหรือดำเนินการ" : "ไม่มีโต๊ะสังเคราะห์ที่ต้องดำเนินการ"}</p>}
  </section>;
}

type ManualOrderLine = { item: PublicMenuItem; quantity: number; specialInstructions: string; takeaway: boolean; optionChoiceIds: string[] };

function ManualStaffOrder({ sessionId, csrfToken, menuItems, menuLoadFailed, onRetryMenu }: {
  sessionId: string; csrfToken: string; menuItems: PublicMenuItem[]; menuLoadFailed: boolean; onRetryMenu: () => void;
}) {
  const [selectedItemId, setSelectedItemId] = useState("");
  const [items, setItems] = useState<ManualOrderLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pendingKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const orderable = menuItems.filter((item) => item.orderable && item.available && !item.soldOut);

  function addItem() {
    const item = orderable.find((candidate) => candidate.id === selectedItemId);
    if (!item || items.length >= 30) return;
    setItems((current) => {
      const existing = current.find((line) => line.item.id === item.id);
      if (existing) return current.map((line) => line.item.id === item.id ? { ...line, quantity: Math.min(20, line.quantity + 1) } : line);
      return [...current, { item, quantity: 1, specialInstructions: "", takeaway: false, optionChoiceIds: [] }];
    });
    setSelectedItemId(""); setNotice(""); setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !items.length) return;
    const input: GuestOrderInput = {
      locale: "th-TH",
      items: items.map(({ item, quantity, specialInstructions, takeaway, optionChoiceIds }) => ({
        itemId: item.id, quantity, specialInstructions, takeaway, optionChoiceIds,
      })),
    };
    const fingerprint = JSON.stringify(input);
    const existingKey = pendingKey.current;
    const requestKey = existingKey?.fingerprint === fingerprint ? existingKey.key : crypto.randomUUID();
    if (existingKey?.fingerprint !== fingerprint) pendingKey.current = { fingerprint, key: requestKey };
    setBusy(true); setError(""); setNotice("");
    try {
      const receipt = await submitStaffDiningOrder(sessionId, input, csrfToken, requestKey);
      pendingKey.current = null; setItems([]);
      setNotice(`ส่งรายการแล้ว · ${receipt.lineCount} รายการ · ${formatOrderPrice(receipt.totalSatang)}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ส่งรายการไม่ได้ กรุณาลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  return <details className="staff-manual-order">
    <summary>บันทึกรายการให้โต๊ะนี้</summary>
    <p>พนักงานบันทึกรายการจากเมนูที่เผยแพร่ ระบบจะตรวจราคาและความพร้อมก่อนส่งเข้าคิว</p>
    {menuLoadFailed ? <div className="staff-error" role="alert"><p>โหลดเมนูไม่ได้ กรุณาลองอีกครั้ง</p>
      <button className="staff-button staff-button--quiet" type="button" onClick={onRetryMenu}>ลองโหลดเมนูอีกครั้ง</button></div>
      : !orderable.length ? <p className="staff-empty">ไม่มีรายการเมนูที่พร้อมสั่ง</p> : <form onSubmit={(event) => void submit(event)}>
        <label>เลือกรายการเมนู
          <select value={selectedItemId} onChange={(event) => setSelectedItemId(event.target.value)}>
            <option value="">เลือกรายการ</option>
            {orderable.filter((item) => !items.some((line) => line.item.id === item.id)).map((item) =>
              <option value={item.id} key={item.id}>{item.name} · {formatOrderPrice(item.priceSatang)}</option>)}
          </select>
        </label>
        <button className="staff-button staff-button--quiet" type="button" onClick={addItem} disabled={!selectedItemId || items.length >= 30}>เพิ่มรายการ</button>
        {items.map((line) => <fieldset className="staff-manual-order__line" key={line.item.id}>
          <legend>{line.item.name} · {formatOrderPrice(line.item.priceSatang)}</legend>
          <label>จำนวน
            <input type="number" min="1" max="20" required value={line.quantity} disabled={busy}
              onChange={(event) => setItems((current) => current.map((candidate) => candidate.item.id === line.item.id
                ? { ...candidate, quantity: Math.max(1, Math.min(20, Number(event.target.value) || 1)) } : candidate))} />
          </label>
          {line.item.optionChoices.length > 0 && <fieldset className="staff-manual-order__choices"><legend>ตัวเลือกเพิ่มเติม</legend>{line.item.optionChoices.map((choice) =>
            <label key={choice.id}><input type="checkbox" checked={line.optionChoiceIds.includes(choice.id)} disabled={busy}
              onChange={(event) => setItems((current) => current.map((candidate) => candidate.item.id === line.item.id
                ? { ...candidate, optionChoiceIds: event.target.checked
                  ? [...candidate.optionChoiceIds, choice.id] : candidate.optionChoiceIds.filter((id) => id !== choice.id) } : candidate))} />
              {choice.name} · {formatOrderPrice(choice.addPriceSatang)}</label>)}</fieldset>}
          <label>คำขอเพิ่มเติม<textarea rows={2} maxLength={300} value={line.specialInstructions} disabled={busy}
            onChange={(event) => setItems((current) => current.map((candidate) => candidate.item.id === line.item.id
              ? { ...candidate, specialInstructions: event.target.value } : candidate))} /></label>
          <label><input type="checkbox" checked={line.takeaway} disabled={busy}
            onChange={(event) => setItems((current) => current.map((candidate) => candidate.item.id === line.item.id
              ? { ...candidate, takeaway: event.target.checked } : candidate))} /> นำกลับ</label>
          <button className="staff-button staff-button--quiet" type="button" disabled={busy}
            onClick={() => setItems((current) => current.filter((candidate) => candidate.item.id !== line.item.id))}>นำออก</button>
        </fieldset>)}
        {error && <p className="staff-error" role="alert">{error}</p>}
        {notice && <p className="staff-notice" role="status" aria-live="polite">{notice}</p>}
        <button className="staff-button" type="submit" disabled={busy || !items.length}>
          {busy ? "กำลังส่ง…" : "ส่งรายการเข้าคิวครัวและเครื่องดื่ม"}
        </button>
      </form>}
  </details>;
}

function formatOrderPrice(satang: number) { return `฿${(satang / 100).toFixed(2)}`; }

function tableStatusLabel(status: string) {
  return ({ available: "ว่าง", reserved: "สำรองแล้ว", occupied: "กำลังใช้บริการ", paying: "กำลังชำระเงิน", paid: "ชำระแล้ว", needs_cleaning: "รอทำความสะอาด", cleaning: "กำลังทำความสะอาด", unavailable: "ปิดใช้งาน" })[status] ?? status;
}
