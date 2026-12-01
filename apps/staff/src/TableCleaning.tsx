import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { AdminSession, StaffDiningSessions, StaffTableOperations } from "../../../packages/contracts/src";
import { closeStaffDiningSession, createWalkInDiningSession, getStaffDiningSessions, getStaffTableOperations, moveStaffDiningSession, updateStaffTableStatus } from "../../../src/client/zone-layout-api";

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

export function TableCleaning({ session }: { session: AdminSession }) {
  const [tables, setTables] = useState<StaffTableOperations["tables"]>([]);
  const [sessions, setSessions] = useState<StaffDiningSessions["sessions"]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [queueSignal, setQueueSignal] = useState("");
  const isMounted = useRef(false);
  const previousNeedsCleaning = useRef<Set<string> | null>(null);
  const canReadDining = session.capabilities.includes("dining:read") || session.capabilities.includes("*");
  const canManageDining = session.capabilities.includes("dining:write") || session.capabilities.includes("*");
  const canClean = session.capabilities.includes("tables:clean") || session.capabilities.includes("*");
  const canManage = session.capabilities.includes("tables:manage") || session.capabilities.includes("*");

  const load = useCallback(async () => {
    try {
      const [operations, dining] = await Promise.all([
        getStaffTableOperations(),
        canReadDining ? getStaffDiningSessions() : Promise.resolve({ sessions: [] as StaffDiningSessions["sessions"] }),
      ]);
      if (!isMounted.current) return;
      const pending = operations.tables.filter((table) => table.status === "needs_cleaning");
      const previous = previousNeedsCleaning.current;
      if (previous) {
        const arrived = pending.filter((table) => !previous.has(table.id)).map((table) => table.displayId);
        setQueueSignal(arrived.length ? `แจ้งเตือนงานใหม่: ${arrived.join(", ")} รอทำความสะอาด` : "");
      }
      previousNeedsCleaning.current = new Set(pending.map((table) => table.id));
      setTables(operations.tables); setSessions(dining.sessions); setError("");
    }
    catch { if (isMounted.current) setError("โหลดสถานะโต๊ะไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { if (isMounted.current) setLoading(false); }
  }, [canReadDining]);

  useEffect(() => {
    isMounted.current = true;
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void load(); };
    void load();
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      isMounted.current = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [load]);

  async function changeStatus(id: string, revision: number, nextStatus: string, reasonCode: string) {
    setBusyId(id); setError(""); setNotice("");
    try {
      await updateStaffTableStatus(id, { expectedRevision: revision, nextStatus, reasonCode }, session.csrfToken);
      setNotice("บันทึกสถานะโต๊ะในฐานข้อมูลตัวอย่างแล้ว");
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
    <header className="staff-heading"><div><p className="staff-eyebrow">TABLE TURNOVER · LOCAL SYNTHETIC</p><h1 id="table-operations-title">โต๊ะและการทำความสะอาด</h1></div><button className="staff-button staff-button--quiet" type="button" onClick={() => void load()}>โหลดสถานะล่าสุด</button></header>
    <p>สถานะการรับแขกและชำระเงินจะเปลี่ยนผ่านขั้นตอนที่เกี่ยวข้องเท่านั้น</p>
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
    {canManageDining && <section className="staff-table-seating" aria-labelledby="walk-in-title">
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
    {canManageDining && <section className="staff-active-sessions" aria-labelledby="active-session-title">
      <h2 id="active-session-title">เซสชันที่กำลังให้บริการ</h2>
      {sessions.length ? <div className="staff-table-grid">{sessions.map((active) => <article className="staff-table-card" key={active.id}>
        <div className="staff-table-card__heading"><div><p className="staff-eyebrow">SESSION · {active.openedAt}</p><h3>{active.partySize} คน</h3></div><span className="staff-state staff-state--occupied">กำลังใช้บริการ</span></div>
        <p>{active.tables.map((table) => `${table.displayId} · ${table.zoneName}`).join(" / ")}</p>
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
    </section> : <p className="staff-empty">ไม่มีโต๊ะสังเคราะห์ที่ต้องดำเนินการ</p>}
  </section>;
}

function tableStatusLabel(status: string) {
  return ({ available: "ว่าง", reserved: "สำรองแล้ว", occupied: "กำลังใช้บริการ", paying: "กำลังชำระเงิน", paid: "ชำระแล้ว", needs_cleaning: "รอทำความสะอาด", cleaning: "กำลังทำความสะอาด", unavailable: "ปิดใช้งาน" })[status] ?? status;
}
