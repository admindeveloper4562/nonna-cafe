import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import type { StaffServiceRequest } from "../../../packages/contracts/src/service-requests";
import { getStaffServiceRequests, updateStaffServiceRequest } from "../../../src/client/service-requests-api";
import { requestBill } from "../../../src/client/billing-api";
import "./service-requests.css";

export function ServiceRequestsDesk({ session }: { session: AdminSession }) {
  const [requests, setRequests] = useState<StaffServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const actionKeys = useRef(new Map<string, string>());

  const refresh = useCallback(async () => {
    const result = await getStaffServiceRequests();
    setRequests(result.requests);
    setError("");
  }, []);

  useEffect(() => {
    let active = true;
    void getStaffServiceRequests().then((result) => { if (active) setRequests(result.requests); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "โหลดคำขอไม่ได้"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function run(request: StaffServiceRequest, action: "acknowledge" | "complete" | "reject", reason?: string) {
    if (busyId) return;
    setBusyId(request.id); setError(""); setNotice("");
    const keyName = `${request.id}:${action}:${request.revision}`;
    const key = actionKeys.current.get(keyName) ?? crypto.randomUUID();
    actionKeys.current.set(keyName, key);
    try {
      const result = await updateStaffServiceRequest(request.id, { action, expectedRevision: request.revision, ...(reason ? { reason } : {}) }, session.csrfToken, key);
      actionKeys.current.delete(keyName);
      setNotice(result.billReference ? `สร้างหรือเรียกใบแจ้งยอด ${result.billReference} จากระบบใบแจ้งยอดเดิมแล้ว` : "อัปเดตสถานะคำขอจากฐานข้อมูลในเครื่องแล้ว");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกคำขอไม่ได้ กรุณาโหลดข้อมูลล่าสุด");
      await refresh().catch(() => undefined);
    } finally { setBusyId(null); }
  }

  async function completeBill(request: StaffServiceRequest) {
    if (!session.capabilities.includes("billing:request") && !session.capabilities.includes("*")) {
      setError("บัญชีนี้ไม่มีสิทธิ์เรียกใบแจ้งยอด โปรดให้ผู้จัดการดำเนินการ");
      return;
    }
    setBusyId(request.id); setError(""); setNotice("");
    try {
      const bill = await requestBill(request.sessionId, session.csrfToken, crypto.randomUUID());
      await updateStaffServiceRequest(request.id, { action: "complete", expectedRevision: request.revision }, session.csrfToken, crypto.randomUUID());
      setNotice(`สร้างหรือเรียกใบแจ้งยอด ${bill.reference} จากระบบใบแจ้งยอดเดิมแล้ว`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "สร้างใบแจ้งยอดไม่ได้ กรุณาตรวจคิวคำสั่งซื้อก่อนลองอีกครั้ง");
      await refresh().catch(() => undefined);
    } finally { setBusyId(null); }
  }

  const canRead = session.capabilities.includes("service-requests:read") || session.capabilities.includes("*");
  if (!canRead) return <section className="staff-service-requests"><h1>ไม่มีสิทธิ์เข้าถึง</h1><p>บัญชีนี้ไม่สามารถดูคำขอบริการที่โต๊ะได้</p></section>;

  return <section className="staff-service-requests" aria-labelledby="service-requests-title">
    <header className="staff-heading"><div><p className="staff-eyebrow">TABLE SERVICE · LOCAL SYNTHETIC</p><h1 id="service-requests-title">คำขอบริการที่โต๊ะ</h1></div>
      <button className="staff-button staff-button--quiet" type="button" disabled={loading || busyId !== null} onClick={() => { setLoading(true); void refresh().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "โหลดคำขอไม่ได้")).finally(() => setLoading(false)); }}>โหลดข้อมูลล่าสุด</button>
    </header>
    <p className="staff-service-requests__note">น้ำสั่งผ่านเมนูที่เผยแพร่ · คำขอน้ำแข็งหรือบรรจุภัณฑ์จะแสดงเมื่อเป็นนโยบายรวมโดยไม่มีค่าใช้จ่ายเท่านั้น รายการที่คิดเงินจะเข้าคิวคำสั่งซื้อปกติ · จานและช้อนส้อมเป็นคำขอไม่มีค่าใช้จ่าย</p>
    {error && <p className="staff-error" role="alert">{error}</p>}{notice && <p className="staff-notice" role="status">{notice}</p>}
    {loading ? <p className="staff-empty" role="status">กำลังโหลดคำขอ…</p> : requests.length ? <div className="staff-service-requests__grid">
      {requests.map((request) => <ServiceRequestCard key={request.id} request={request} busy={busyId === request.id}
        onAcknowledge={() => void run(request, "acknowledge")}
        onComplete={() => request.type === "bill" ? void completeBill(request) : void run(request, "complete")}
        onReject={(reason) => void run(request, "reject", reason)} />)}
    </div> : <p className="staff-empty">ยังไม่มีคำขอในเซสชันโต๊ะที่เปิดอยู่</p>}
  </section>;
}

function ServiceRequestCard({ request, busy, onAcknowledge, onComplete, onReject }: {
  request: StaffServiceRequest; busy: boolean; onAcknowledge: () => void; onComplete: () => void; onReject: (reason: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const waitingForPolicy = request.pricingState === "awaiting_policy";
  const openRejectionForm = () => { setReason(""); setReasonError(""); setRejecting(true); };
  return <article className="staff-service-request">
    <div className="staff-service-request__top"><div><p className="staff-eyebrow">{request.tableDisplay} · {request.zoneNames || "—"}</p>
      <h2>{requestLabel(request.type)}</h2></div><span className={`staff-state staff-state--${request.status}`}>{requestStatus(request.status, waitingForPolicy)}</span></div>
    <p>{request.quantity > 1 ? `จำนวน ${request.quantity}` : "คำขอจากลูกค้าโต๊ะ"}{request.type === "bill" && request.billId ? " · ใบแจ้งยอดมีอยู่แล้ว" : ""}</p>
    {(["ice", "takeaway_packaging"].includes(request.type) && request.pricingState === "no_charge") && <p className="staff-service-request__policy">ได้รับอนุมัติเป็นบริการรวมโดยไม่มีค่าใช้จ่าย · ไม่มีข้อมูลส่วนบุคคลในคำขอ</p>}
    {waitingForPolicy && <p className="staff-service-request__policy">รอการยืนยันนโยบายที่มี revision ก่อนตอบรับหรือให้บริการ</p>}
    <p className="staff-service-request__time">{new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }).format(new Date(request.createdAt))}</p>
    {request.status === "requested" && <div className="staff-service-request__actions"><button type="button" className="staff-button" disabled={busy} onClick={onAcknowledge}>รับทราบ</button><button type="button" className="staff-button staff-button--quiet" disabled={busy} onClick={openRejectionForm}>ปฏิเสธพร้อมเหตุผล</button></div>}
    {request.status === "acknowledged" && <div className="staff-service-request__actions">
      {waitingForPolicy ? <span className="staff-service-request__policy">ยังไม่สามารถทำเครื่องหมายว่าเสร็จได้</span>
        : <button type="button" className="staff-button" disabled={busy} onClick={onComplete}>{request.type === "bill" ? "สร้าง/เรียกใบแจ้งยอดและปิดคำขอ" : "ทำเครื่องหมายว่าเสร็จ"}</button>}
      <button type="button" className="staff-button staff-button--quiet" disabled={busy} onClick={openRejectionForm}>ปฏิเสธพร้อมเหตุผล</button>
    </div>}
    {rejecting && (request.status === "requested" || request.status === "acknowledged") && <form className="staff-actions" onSubmit={(event) => {
      event.preventDefault();
      const normalizedReason = reason.trim();
      if (!normalizedReason) { setReasonError("กรุณากรอกเหตุผลก่อนยืนยัน"); return; }
      onReject(normalizedReason);
    }}>
      <label htmlFor={`service-request-reason-${request.id}`}>เหตุผลที่ปฏิเสธ (จำเป็น)
        <textarea id={`service-request-reason-${request.id}`} rows={3} maxLength={300} required disabled={busy} value={reason}
          aria-describedby={reasonError ? `service-request-reason-error-${request.id}` : undefined}
          onChange={(event) => { setReason(event.target.value); setReasonError(""); }}
          style={{ width: "100%", minHeight: "5rem", border: "1px solid rgb(38 59 42 / 24%)", padding: ".55rem .7rem", color: "#263b2a", background: "#fffdf8", font: "inherit" }} />
      </label>
      {reasonError && <span id={`service-request-reason-error-${request.id}`} className="staff-error" role="alert">{reasonError}</span>}
      <div className="staff-service-request__actions">
        <button type="submit" className="staff-button" disabled={busy || !reason.trim()}>ยืนยันการปฏิเสธ</button>
        <button type="button" className="staff-button staff-button--quiet" disabled={busy} onClick={() => { setRejecting(false); setReason(""); setReasonError(""); }}>ยกเลิก</button>
      </div>
    </form>}
    {request.type === "bill" && request.status === "completed" && request.billId && <p className="staff-service-request__policy">ใบแจ้งยอดอ้างอิงถูกเก็บในคิวใบแจ้งยอด (ID {request.billId.slice(0, 8)}…)</p>}
  </article>;
}

function requestLabel(type: StaffServiceRequest["type"]) {
  return ({ assistance: "ขอความช่วยเหลือ", ice: "ขอน้ำแข็ง", plates: "ขอจานเพิ่ม", utensils: "ขอช้อนส้อมเพิ่ม", takeaway_packaging: "ขอบรรจุภัณฑ์กลับบ้าน", bill: "ขอเรียกเก็บเงิน" })[type];
}

function requestStatus(status: StaffServiceRequest["status"], waitingForPolicy: boolean) {
  if (waitingForPolicy && (status === "requested" || status === "acknowledged")) return "รอยืนยันนโยบาย";
  return ({ requested: "รอตอบรับ", acknowledged: "รับทราบแล้ว", completed: "เสร็จแล้ว", rejected: "ปฏิเสธ" })[status];
}
