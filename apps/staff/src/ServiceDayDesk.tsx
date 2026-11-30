import { useCallback, useEffect, useState } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import type { ServiceDayCurrentSchema } from "../../../packages/contracts/src/service-days";
import { closeServiceDay, getCurrentServiceDay, openServiceDay } from "../../../src/client/service-days-api";
import type { z } from "zod";

type Snapshot = z.infer<typeof ServiceDayCurrentSchema>;

export function ServiceDayDesk({ session }: { session: AdminSession }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => getCurrentServiceDay(), []);

  useEffect(() => {
    let active = true;
    void load().then((value) => { if (active) { setSnapshot(value); setError(""); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "โหลดวันบริการไม่ได้"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setSnapshot(await load()); setError(""); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "โหลดวันบริการไม่ได้"); }
    finally { setLoading(false); }
  }, [load]);

  async function run(action: () => Promise<{ serviceDay: NonNullable<Snapshot["serviceDay"]>; blockers: Snapshot["blockers"] }>, message: string) {
    setBusy(true); setError(""); setNotice("");
    try { setSnapshot(await action()); setNotice(message); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกวันบริการไม่ได้"); await refresh(); }
    finally { setBusy(false); }
  }

  const day = snapshot?.serviceDay ?? null;
  const blockers = snapshot?.blockers;
  const blocked = Boolean(blockers && (blockers.activeSessions || blockers.unsettledBills || blockers.pendingPaymentVerifications || blockers.financialReconciliationIssues));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const canOpen = !day || (day.status === "closed" && day.businessDate < today);

  return <section className="staff-service-day" aria-labelledby="service-day-title">
    <header className="staff-heading"><div><p className="staff-eyebrow">SERVICE DAY · LOCAL SYNTHETIC</p><h1 id="service-day-title">วันบริการ</h1></div>
      <button className="staff-button staff-button--quiet" type="button" disabled={loading || busy} onClick={() => void refresh()}>โหลดข้อมูลล่าสุด</button></header>
    <p className="staff-service-day__note">วันธุรกิจใช้เวลา Asia/Bangkok · การปิดวันจะรอให้รอบโต๊ะ ใบแจ้งยอด การตรวจชำระ และการตรวจความสอดคล้องของยอดเสร็จก่อน</p>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="staff-success" role="status">{notice}</p>}
    {loading ? <p role="status">กำลังโหลดสถานะวันบริการ…</p> : <div className="staff-service-day__card">
      <div><p className="staff-eyebrow">สถานะปัจจุบัน</p><h2>{day ? day.status === "open" ? "เปิดให้บริการ" : day.status === "closing" ? "กำลังปิดวัน" : "ปิดวันแล้ว" : "ยังไม่เปิดวันบริการ"}</h2>
        {day && <p>วันที่ธุรกิจ {day.businessDate} · เปิดเมื่อ {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }).format(new Date(day.openedAt))}</p>}
      </div>
      {day?.status === "open" && <button className="staff-button" type="button" disabled={busy || blocked} onClick={() => void run(() => closeServiceDay(day.id, day.revision, session.csrfToken), "ปิดวันบริการแล้ว")}>ปิดวันบริการ</button>}
      {day?.status === "closing" && <p role="status">วันบริการกำลังปิด กรุณาโหลดสถานะใหม่ก่อนดำเนินการ</p>}
      {canOpen && <button className="staff-button" type="button" disabled={busy} onClick={() => void run(() => openServiceDay(session.csrfToken), "เปิดวันบริการตามวันที่ธุรกิจในกรุงเทพฯ แล้ว")}>เปิดวันบริการวันนี้</button>}
      {day?.status === "closed" && day.businessDate === today && <p role="status">วันบริการของวันนี้ปิดแล้ว</p>}
      {blockers && <div className="staff-service-day__blockers" aria-label="รายการที่ต้องจัดการก่อนปิดวัน">
        <h3>ก่อนปิดวัน</h3><ul><li>รอบโต๊ะที่ยังเปิด: {blockers.activeSessions}</li><li>ใบแจ้งยอดที่ยังไม่ชำระ: {blockers.unsettledBills}</li><li>รายการชำระที่รอตรวจ: {blockers.pendingPaymentVerifications}</li><li>ยอดที่ต้องตรวจสอบความสอดคล้อง: {blockers.financialReconciliationIssues}</li></ul>
      </div>}
    </div>}
  </section>;
}
