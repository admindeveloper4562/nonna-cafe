import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminSession, StaffDiningSessions, StaffTableOperations } from "../../../packages/contracts/src";
import { closeStaffDiningSession, createWalkInDiningSession, getStaffDiningSessions, getStaffTableOperations, moveStaffDiningSession, updateStaffTableStatus } from "../../../src/client/zone-layout-api";

export function TableCleaning({ session }: { session: AdminSession }) {
  const [tables, setTables] = useState<StaffTableOperations["tables"]>([]);
  const [sessions, setSessions] = useState<StaffDiningSessions["sessions"]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canManage = session.capabilities.includes("tables:manage") || session.capabilities.includes("*");

  const load = useCallback(async () => {
    try {
      const [operations, dining] = await Promise.all([getStaffTableOperations(), getStaffDiningSessions()]);
      setTables(operations.tables); setSessions(dining.sessions); setError("");
    }
    catch { setError("โหลดสถานะโต๊ะไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([getStaffTableOperations(), getStaffDiningSessions()]).then(([operations, dining]) => {
      if (active) { setTables(operations.tables); setSessions(dining.sessions); setError(""); }
    }).catch(() => {
      if (active) setError("โหลดสถานะโต๊ะไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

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

  return <section className="staff-table-operations" aria-labelledby="table-operations-title">
    <header className="staff-heading"><div><p className="staff-eyebrow">TABLE TURNOVER · LOCAL SYNTHETIC</p><h1 id="table-operations-title">โต๊ะและการทำความสะอาด</h1></div><button className="staff-button staff-button--quiet" type="button" onClick={() => void load()}>โหลดสถานะล่าสุด</button></header>
    <p>สถานะการรับแขกและชำระเงินจะเปลี่ยนผ่านขั้นตอนที่เกี่ยวข้องเท่านั้น</p>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="staff-notice" role="status">{notice}</p>}
    <section className="staff-table-seating" aria-labelledby="walk-in-title">
      <h2 id="walk-in-title">จัดที่นั่งลูกค้าเดินเข้า</h2>
      <p>บันทึกเฉพาะจำนวนผู้มาใช้บริการและโต๊ะ ไม่มีข้อมูลติดต่อ</p>
      <form onSubmit={(event) => void openWalkIn(event)}>
        <label>จำนวนผู้มาใช้บริการ<input name="partySize" type="number" min="1" max="100" defaultValue="1" required /></label>
        <fieldset><legend>เลือกโต๊ะว่าง · เลือกหลายโต๊ะได้เฉพาะคู่ที่ตั้งค่าไว้</legend>
          {availableTables.length ? availableTables.map((table) => <label key={table.id}><input type="checkbox" name="tableIds" value={table.id} />{table.displayId} · {table.capacity} ที่นั่ง · {table.zoneName}</label>) : <span>ไม่มีโต๊ะว่างในข้อมูลตัวอย่าง</span>}
        </fieldset>
        <button className="staff-button" type="submit" disabled={!availableTables.length || busyId === "session"}>จัดที่นั่งและเปิดเซสชัน</button>
      </form>
    </section>
    <section className="staff-active-sessions" aria-labelledby="active-session-title">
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
    </section>
    {loading ? <p className="staff-empty" role="status">กำลังโหลดโต๊ะ…</p> : tables.length ? <div className="staff-table-grid">
      {tables.map((table) => <article className="staff-table-card" key={table.id}>
        <div className="staff-table-card__heading"><div><p className="staff-eyebrow">{table.zoneName}</p><h2>{table.displayId}</h2></div><span className={`staff-state staff-state--${table.status}`}>{tableStatusLabel(table.status)}</span></div>
        <div className="staff-table-card__actions">
          {table.status === "available" && <button className="staff-button staff-button--quiet" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "needs_cleaning", "table_marked_dirty")}>ระบุว่าต้องทำความสะอาด</button>}
          {table.status === "needs_cleaning" && <button className="staff-button" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "cleaning", "cleaning_started")}>เริ่มทำความสะอาด</button>}
          {table.status === "cleaning" && <button className="staff-button" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "available", "cleaning_completed")}>ยืนยันทำความสะอาดเสร็จ</button>}
          {canManage && table.status === "available" && <button className="staff-button staff-button--danger" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "unavailable", "temporary_closure")}>ปิดโต๊ะชั่วคราว</button>}
          {canManage && table.status === "unavailable" && <button className="staff-button" type="button" disabled={busyId === table.id} onClick={() => void changeStatus(table.id, table.revision, "available", "reopened")}>เปิดโต๊ะอีกครั้ง</button>}
        </div>
      </article>)}
    </div> : <p className="staff-empty">ไม่มีโต๊ะสังเคราะห์ที่ต้องดำเนินการ</p>}
  </section>;
}

function tableStatusLabel(status: string) {
  return ({ available: "ว่าง", reserved: "สำรองแล้ว", occupied: "กำลังใช้บริการ", paying: "กำลังชำระเงิน", paid: "ชำระแล้ว", needs_cleaning: "รอทำความสะอาด", cleaning: "กำลังทำความสะอาด", unavailable: "ปิดใช้งาน" })[status] ?? status;
}
