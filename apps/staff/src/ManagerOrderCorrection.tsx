import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiErrorSchema,
  ManagerOrderCorrectionContextSchema,
  OrderChangeResultSchema,
  type AdminSession,
  type ManagerOrderCorrectionContext,
} from "../../../packages/contracts/src";
import "./manager-order-correction.css";

type DraftLine = { include: boolean; quantity: number; specialInstructions: string; takeaway: boolean; optionChoiceIds: string[] };

export function ManagerOrderCorrection({ orderId, session, onCancel, onSaved }: {
  orderId: string; session: AdminSession; onCancel: () => void; onSaved: () => void;
}) {
  const [context, setContext] = useState<ManagerOrderCorrectionContext | null>(null);
  const [draft, setDraft] = useState<Record<string, DraftLine>>({});
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const retry = useRef<{ fingerprint: string; key: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/v1/staff/orders/${encodeURIComponent(orderId)}/correction-context`, {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" },
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "โหลดรายการสำหรับแก้ไขไม่ได้");
      const parsed = ManagerOrderCorrectionContextSchema.parse(body);
      setContext(parsed);
      setDraft(Object.fromEntries(parsed.items.map((line, index) => [
        `${line.itemId}:${index}`, { include: true, quantity: line.quantity, specialInstructions: line.specialInstructions,
          takeaway: line.takeaway, optionChoiceIds: line.optionChoices.map(({ id }) => id) },
      ])));
      setConfirmed(false); setNotice(""); retry.current = null;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "โหลดรายการสำหรับแก้ไขไม่ได้"); }
    finally { setLoading(false); }
  }, [orderId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const activeLines = context?.items.flatMap((line, index) => {
    const key = `${line.itemId}:${index}`;
    const value = draft[key];
    return value?.include ? [{ ...line, key, ...value }] : [];
  }) ?? [];
  const previewSatang = activeLines.reduce((sum, line) => {
    const basePrice = line.unitPriceSatang - line.optionChoices.reduce((amount, choice) => amount + choice.addPriceSatang, 0);
    const selectedPrice = line.optionChoices.reduce((amount, choice) => amount + (line.optionChoiceIds.includes(choice.id) ? choice.addPriceSatang : 0), 0);
    return sum + (basePrice + selectedPrice) * line.quantity;
  }, 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!context || !reason.trim() || !confirmed || !activeLines.length || !Number.isSafeInteger(previewSatang)) return;
    const body = {
      expectedRevision: context.revision,
      items: activeLines.map(({ itemId, quantity, specialInstructions, takeaway, optionChoiceIds }) => ({ itemId, quantity, specialInstructions, takeaway, optionChoiceIds })),
      reason: reason.trim(),
    };
    const fingerprint = JSON.stringify(body);
    if (!retry.current || retry.current.fingerprint !== fingerprint) retry.current = { fingerprint, key: crypto.randomUUID() };
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/v1/staff/orders/${encodeURIComponent(orderId)}/correction`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken, "Idempotency-Key": retry.current.key },
        body: JSON.stringify(body),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 409) retry.current = null;
        throw new Error(ApiErrorSchema.safeParse(result).success ? ApiErrorSchema.parse(result).message : "บันทึกการแก้ไขไม่ได้");
      }
      const saved = OrderChangeResultSchema.parse(result);
      retry.current = null;
      setNotice(`บันทึกแล้ว · ยอดรายการใหม่ ${formatBaht(saved.totalSatang)}`);
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่ได้ · ตรวจสอบรายการแล้วลองซ้ำ"); }
    finally { setBusy(false); }
  }

  return <section className="staff-order-correction" aria-labelledby="order-correction-title">
    <header><div><p className="staff-eyebrow">MANAGER REVIEW · SYNTHETIC ORDER</p><h2 id="order-correction-title">แก้ไขคำสั่งซื้อหลังเริ่มเตรียม</h2></div>
      <button className="staff-button staff-button--quiet" type="button" onClick={onCancel}>ปิด</button></header>
    <p>ตรวจสอบรายการทั้งหมดก่อนบันทึก ระบบเก็บคำสั่งเดิมไว้ในประวัติและสร้างรายการทดแทน ยอดจริงใช้ราคาจากเมนูที่เผยแพร่ขณะบันทึก</p>
    {error && <p role="alert" className="staff-error">{error}</p>}{notice && <p role="status" className="staff-notice">{notice}</p>}
    {loading ? <p role="status">กำลังโหลดรายการ…</p> : context ? <form onSubmit={(event) => void submit(event)}>
      <p>รหัสคำสั่ง <code>{context.orderId}</code> · revision {context.revision} · {context.status}</p>
      <fieldset disabled={busy}>
        <legend>รายการที่ยังมีผลในคำสั่งนี้</legend>
        {context.items.map((line, index) => {
          const key = `${line.itemId}:${index}`;
          const value = draft[key] ?? { include: true, quantity: line.quantity, specialInstructions: line.specialInstructions,
            takeaway: line.takeaway, optionChoiceIds: line.optionChoices.map(({ id }) => id) };
          return <div className="staff-order-correction__line" key={key}>
            <label><input type="checkbox" checked={value.include} onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, include: event.target.checked } }))} />
              <span><b>{line.name}</b><small>{line.status} · เดิม {formatBaht(line.lineTotalSatang)}</small></span></label>
            <label>จำนวน<input aria-label={`จำนวน ${line.name}`} type="number" min={1} max={20} step={1} disabled={!value.include} value={value.quantity}
              onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, quantity: Number(event.target.value) } }))} /></label>
            <label>คำขอ<textarea rows={2} maxLength={300} disabled={!value.include} value={value.specialInstructions}
              onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, specialInstructions: event.target.value } }))} /></label>
            {line.optionChoices.map((choice) => <label key={choice.id}><input type="checkbox" disabled={!value.include} checked={value.optionChoiceIds.includes(choice.id)}
              onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, optionChoiceIds: event.target.checked ? [...value.optionChoiceIds, choice.id] : value.optionChoiceIds.filter((id) => id !== choice.id) } }))} />
              {choice.name} · เพิ่ม {formatBaht(choice.addPriceSatang)}</label>)}
            <label><input type="checkbox" disabled={!value.include} checked={value.takeaway} onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, takeaway: event.target.checked } }))} /> นำกลับ</label>
          </div>;
        })}
      </fieldset>
      <label>เหตุผลในการแก้ไข<textarea required minLength={1} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <p>ยอดประเมินจาก snapshot เดิม: <b>{formatBaht(previewSatang)}</b></p>
      <label className="staff-order-correction__confirmation"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> ตรวจสอบรายการและยืนยันให้ใช้ราคาปัจจุบันจากเมนูที่เผยแพร่</label>
      <div className="staff-order-correction__actions">
        <button className="staff-button" type="submit" disabled={busy || !activeLines.length || !reason.trim() || !confirmed}>{busy ? "กำลังบันทึก…" : "ยืนยันการแก้ไข"}</button>
        <button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void load()}>โหลด revision ล่าสุด</button>
      </div>
      <p className="staff-kitchen__note">หากคำสั่งถูกผูกกับใบแจ้งยอดหรือสถานะเปลี่ยน ระบบจะปฏิเสธการแก้ไขและคงประวัติเดิม</p>
    </form> : <button className="staff-button staff-button--quiet" type="button" onClick={() => void load()}>ลองโหลดอีกครั้ง</button>}
  </section>;
}

function formatBaht(satang: number) {
  return new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(satang / 100);
}
