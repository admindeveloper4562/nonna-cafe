import { useCallback, useEffect, useState } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import type { ServiceDayCurrentSchema } from "../../../packages/contracts/src/service-days";
import { closeServiceDay, getCurrentServiceDay, openServiceDay, queueServiceDayNotificationSummary, reconcileServiceDay, recordServiceDayPaperPayment, recordServiceDayRecovery } from "../../../src/client/service-days-api";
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
  const [recoveryPaymentId, setRecoveryPaymentId] = useState("");
  const [paperReference, setPaperReference] = useState("");
  const [originalOccurredAt, setOriginalOccurredAt] = useState("");
  const [existingBillReference, setExistingBillReference] = useState("");
  const [newPaperReference, setNewPaperReference] = useState("");
  const [newOriginalOccurredAt, setNewOriginalOccurredAt] = useState("");
  const [paperTotalBaht, setPaperTotalBaht] = useState("");
  const [paperReceivedBaht, setPaperReceivedBaht] = useState("");
  const [paperMethod, setPaperMethod] = useState<"cash" | "bank_transfer">("cash");
  const [paperTransactionReference, setPaperTransactionReference] = useState("");
  const [confirmPaperReceived, setConfirmPaperReceived] = useState(false);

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
  const canQueueSummary = (session.user.role === "owner" || session.user.role === "manager")
    && (session.capabilities.includes("rms:notifications:manage") || session.capabilities.includes("*"));
  const summaryReady = snapshot?.reconciliations.every((item) => item.status === "reconciled" || item.status === "not_required") ?? false;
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
      {day?.status === "closed" && canQueueSummary && <section className="staff-service-day__reconciliation" aria-labelledby="service-day-summary-title">
        <h3 id="service-day-summary-title">สรุปยอดวันบริการ</h3>
        <p>เพิ่มยอดรวมที่ตรวจสอบแล้วเข้าคิว LINE · การเข้าคิวไม่ยืนยันว่าข้อความถึงผู้รับ</p>
        {summaryReady
          ? <button className="staff-button staff-button--quiet" type="button" disabled={busy}
            onClick={() => void run(() => queueServiceDayNotificationSummary(day.id, session.csrfToken), "เพิ่มสรุปวันบริการเข้าคิว LINE แล้ว · ยังไม่มีการยืนยันว่าข้อความถึงผู้รับ")}>เพิ่มสรุปเข้าคิว</button>
          : <p role="status">ตรวจสอบยอดวันบริการให้ครบก่อนจัดคิวสรุป</p>}
      </section>}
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
      {day?.status === "open" && <section className="staff-service-day__recovery" aria-labelledby="paper-recovery-title">
        <h3 id="paper-recovery-title">บันทึกที่มาการกู้คืนจากเอกสารกระดาษ</h3>
        <p>แนบหลักฐานอ้างอิงกับรายการรับชำระที่ยืนยันแล้ว รายการนี้ไม่เพิ่มหรือลดยอดเงิน และไม่แทนการตรวจรับเงินจริง</p>
        {snapshot?.recoveryPayments.length ? <ul className="staff-service-day__recovery-list">
          {snapshot.recoveryPayments.map((payment) => <li key={payment.paymentId}>
            <strong>{payment.billReference}</strong> · {payment.method === "cash" ? "เงินสด" : "โอนเงิน"} · {money(payment.receivedSatang - payment.changeSatang)} บาท · {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }).format(new Date(payment.verifiedAt))}
            {payment.recovery ? <span> · กระดาษ {payment.recovery.paperReference} · เวลาต้นฉบับ {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }).format(new Date(payment.recovery.originalOccurredAt))}</span> : <span> · ยังไม่มีข้อมูลกู้คืน</span>}
          </li>)}
        </ul> : <p>ยังไม่มีรายการรับเงินจริงที่ยืนยันแล้วสำหรับวันบริการนี้</p>}
        {snapshot?.recoveryPayments.some((payment) => !payment.recovery) && <form onSubmit={(event) => {
          event.preventDefault();
          if (!day || !recoveryPaymentId || !paperReference.trim() || !originalOccurredAt) return;
          const timestamp = bangkokLocalToUtc(originalOccurredAt);
          if (!timestamp) { setError("กรุณาระบุเวลา Asia/Bangkok ที่ถูกต้อง"); return; }
          void run(() => recordServiceDayRecovery(day.id, {
            paymentId: recoveryPaymentId, paperReference: paperReference.trim(), originalOccurredAt: timestamp,
          }, session.csrfToken), "บันทึกที่มาการกู้คืนแล้ว โดยไม่เปลี่ยนยอดชำระ");
        }}>
          <label>รายการชำระที่ยืนยันแล้ว<select value={recoveryPaymentId} onChange={(event) => setRecoveryPaymentId(event.target.value)} required>
            <option value="">เลือกรายการ</option>
            {snapshot.recoveryPayments.filter((payment) => !payment.recovery).map((payment) => <option key={payment.paymentId} value={payment.paymentId}>
              {payment.billReference} · {payment.method === "cash" ? "เงินสด" : "โอนเงิน"} · {money(payment.receivedSatang - payment.changeSatang)} บาท
            </option>)}
          </select></label>
          <label>เลขอ้างอิงใบกระดาษ<input value={paperReference} onChange={(event) => setPaperReference(event.target.value)} minLength={3} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._/-]{2,79}" autoComplete="off" required /></label>
          <label>เวลาที่ระบุบนเอกสาร (Asia/Bangkok)<input type="datetime-local" step={1} value={originalOccurredAt} onChange={(event) => setOriginalOccurredAt(event.target.value)} required /></label>
          <button className="staff-button staff-button--quiet" type="submit" disabled={busy || !recoveryPaymentId || !paperReference.trim() || !originalOccurredAt}>บันทึกข้อมูลกู้คืน</button>
        </form>}
        {(session.capabilities.includes("service-days:manage") || session.capabilities.includes("*")) && <form onSubmit={(event) => {
          event.preventDefault();
          if (!day || !newPaperReference.trim() || !newOriginalOccurredAt || !confirmPaperReceived) return;
          const totalSatang = parseBahtInput(paperTotalBaht);
          const receivedSatang = parseBahtInput(paperReceivedBaht);
          const occurredAt = bangkokLocalToUtc(newOriginalOccurredAt);
          if (totalSatang === null || receivedSatang === null || !occurredAt) {
            setError("กรุณาตรวจสอบยอดเงินและเวลาตามเวลา Asia/Bangkok"); return;
          }
          void run(() => recordServiceDayPaperPayment(day.id, {
            paperReference: newPaperReference.trim(),
            existingBillReference: existingBillReference.trim() || undefined,
            totalSatang, method: paperMethod, receivedSatang,
            transactionReference: paperMethod === "bank_transfer" ? paperTransactionReference.trim() : undefined,
            originalOccurredAt: occurredAt, confirmReceived: true,
          }, session.csrfToken), "บันทึกใบกระดาษและรายการรับชำระแล้ว บัญชีรายรับอ้างอิงใบแจ้งยอดและการชำระชุดเดียว");
        }}>
          <h4>บันทึกใบกระดาษที่ยังไม่มีในระบบ</h4>
          <p>สำหรับยอดกระดาษที่ไม่พบในฐานข้อมูล ระบบจะสร้างใบแจ้งยอดและรายการชำระมาตรฐานพร้อมข้อมูลที่มา การบันทึกนี้ไม่ใช่การยืนยันสลิปจากภาพ</p>
          <label>เลขอ้างอิงเอกสารกระดาษ<input value={newPaperReference} onChange={(event) => setNewPaperReference(event.target.value)} minLength={3} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._/-]{2,79}" autoComplete="off" required /></label>
          <label>อ้างอิงใบแจ้งยอดในระบบ (ถ้ามี)<input value={existingBillReference} onChange={(event) => setExistingBillReference(event.target.value)} maxLength={80} autoComplete="off" /></label>
          <label>ยอดใบแจ้งยอด (บาท)<input inputMode="decimal" value={paperTotalBaht} onChange={(event) => setPaperTotalBaht(event.target.value)} placeholder="เช่น 245.00" required /></label>
          <label>วิธีชำระ<select value={paperMethod} onChange={(event) => setPaperMethod(event.target.value as "cash" | "bank_transfer")}><option value="cash">เงินสด</option><option value="bank_transfer">โอนเงิน</option></select></label>
          <label>รับเงินจริงแล้ว (บาท)<input inputMode="decimal" value={paperReceivedBaht} onChange={(event) => setPaperReceivedBaht(event.target.value)} required /></label>
          {paperMethod === "bank_transfer" && <label>เลขอ้างอิงธุรกรรม<input value={paperTransactionReference} onChange={(event) => setPaperTransactionReference(event.target.value)} maxLength={120} required /></label>}
          <label>เวลาบนเอกสาร (Asia/Bangkok)<input type="datetime-local" step={1} value={newOriginalOccurredAt} onChange={(event) => setNewOriginalOccurredAt(event.target.value)} required /></label>
          <label><span><input type="checkbox" checked={confirmPaperReceived} onChange={(event) => setConfirmPaperReceived(event.target.checked)} required /> ยืนยันว่าผู้จัดการตรวจสอบการรับเงินจริงแล้ว</span></label>
          <button className="staff-button staff-button--quiet" type="submit" disabled={busy || !confirmPaperReceived || !newPaperReference.trim() || !paperTotalBaht.trim() || !paperReceivedBaht.trim() || !newOriginalOccurredAt}>บันทึกใบกระดาษและรับชำระ</button>
        </form>}
      </section>}
    </div>}
  </section>;
}

export function bangkokLocalToUtc(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const seconds = match[2] ?? "00";
  const parsed = new Date(`${match[1]}:${seconds}+07:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(parsed);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  const roundTrip = `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}`;
  if (roundTrip !== `${match[1]}:${seconds}`) return null;
  return parsed.toISOString();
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
