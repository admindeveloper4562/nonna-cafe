import { useCallback, useEffect, useState } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import type { ServiceDayCurrentSchema } from "../../../packages/contracts/src/service-days";
import { closeServiceDay, getCurrentServiceDay, openServiceDay, reconcileServiceDay } from "../../../src/client/service-days-api";
import type { z } from "zod";

type Snapshot = z.infer<typeof ServiceDayCurrentSchema>;

export function ServiceDayDesk({ session }: { session: AdminSession }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [countedBaht, setCountedBaht] = useState<Record<"cash" | "bank_transfer", string>>({ cash: "", bank_transfer: "" });
  const [varianceReason, setVarianceReason] = useState<Record<"cash" | "bank_transfer", string>>({ cash: "", bank_transfer: "" });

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

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); setSnapshot(await load()); setNotice(message); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกวันบริการไม่ได้"); await refresh(); }
    finally { setBusy(false); }
  }

  const day = snapshot?.serviceDay ?? null;
  const blockers = snapshot?.blockers;
  const blocked = Boolean(blockers && (blockers.activeSessions || blockers.unsettledBills || blockers.pendingPaymentVerifications || blockers.financialReconciliationIssues || blockers.unreconciledPaymentMethods));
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
        <h3>ก่อนปิดวัน</h3><ul><li>รอบโต๊ะที่ยังเปิด: {blockers.activeSessions}</li><li>ใบแจ้งยอดที่ยังไม่ชำระ: {blockers.unsettledBills}</li><li>รายการชำระที่รอตรวจ: {blockers.pendingPaymentVerifications}</li><li>ยอดที่ต้องตรวจสอบความสอดคล้อง: {blockers.financialReconciliationIssues}</li><li>วิธีชำระที่ยังไม่กระทบยอด: {blockers.unreconciledPaymentMethods}</li></ul>
      </div>}
      {day?.status === "open" && snapshot?.reconciliations.map((item) => {
        const actual = parseBahtInput(countedBaht[item.method]);
        const hasVariance = actual !== null && actual !== item.expectedSatang;
        const methodName = item.method === "cash" ? "เงินสด" : "โอนเงิน";
        return <section className="staff-service-day__reconciliation" key={item.method} aria-label={`กระทบยอด${methodName}`}>
          <h3>กระทบยอด{methodName}</h3>
          {item.status === "not_required" ? <p>ยังไม่มีรายการรับเงินจริงที่ยืนยันแล้ว · ไม่ต้องบันทึกยอดนับ</p> : <>
            <p>รายการรับหรือคืนเงินแล้ว {item.expectedPaymentCount} รายการ · ยอดสุทธิที่บันทึก {money(item.expectedSatang)} บาท</p>
            {item.record && <p role="status">ยอดที่ตรวจนับล่าสุด {money(item.record.countedSatang)} บาท · {item.status === "stale" ? "ยอดอ้างอิงเปลี่ยน กรุณากระทบยอดใหม่" : "บันทึกแล้ว"}{item.record.varianceReason ? ` · เหตุผล: ${item.record.varianceReason}` : ""}</p>}
            <form onSubmit={(event) => {
              event.preventDefault();
              if (!day || actual === null) return;
              void run(() => reconcileServiceDay(day.id, {
                method: item.method, expectedRevision: item.record?.revision ?? 0,
                expectedPaymentCount: item.expectedPaymentCount, expectedSatang: item.expectedSatang,
                countedSatang: actual, varianceReason: varianceReason[item.method],
              }, session.csrfToken), `บันทึกยอดกระทบ${methodName}แล้ว`);
            }}>
              <label>ยอดตรวจนับจริง (บาท)<input aria-label={`ยอดตรวจนับจริง ${methodName} (บาท)`} inputMode="decimal" value={countedBaht[item.method]} onChange={(event) => setCountedBaht((current) => ({ ...current, [item.method]: event.target.value }))} required /></label>
              {hasVariance && <label>เหตุผลยอดต่าง<input aria-label={`เหตุผลยอดต่าง ${methodName}`} value={varianceReason[item.method]} onChange={(event) => setVarianceReason((current) => ({ ...current, [item.method]: event.target.value }))} maxLength={300} required /></label>}
              <button className="staff-button staff-button--quiet" type="submit" disabled={busy || actual === null || (hasVariance && !varianceReason[item.method].trim())}>บันทึกกระทบยอด</button>
            </form>
          </>}
        </section>;
      })}
    </div>}
  </section>;
}

export function parseBahtInput(value: string) {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

function money(satang: number) {
  return new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(satang / 100);
}
