import { useCallback, useEffect, useRef, useState } from "react";
import { PrivacyRequestInputSchema, type AdminSession, type FeedbackRetentionManagement } from "../../../packages/contracts/src";
import type { PrivacyAdminResponse, PrivacyRequestInput, ProtectedPrivacyRetentionPreview } from "../../../src/client/privacy-api";
import {
  activateRetentionPolicy, createRetentionException, createPrivacyHold, createPrivacyRequest, draftRetentionPolicy,
  executePrivacyRequest, getPrivacyManagement, getPrivacyRequest, liftPrivacyHold, reconcileRestoredPrivacyData,
  resolvePrivacyRequest, revokeRetentionException, verifyPrivacyRequest, disposeEmployeePhoto, minimizeFormerEmployeeMetadata,
  getProtectedPrivacyRetentionPreview,
  getFeedbackRetentionPolicies, draftFeedbackRetentionPolicy, activateFeedbackRetentionPolicy, retireFeedbackRetentionPolicy,
} from "../../../src/client/privacy-api";
import "./privacy.css";

type Props = { session: AdminSession; localDevelopment: boolean };
type RecordType = "reservation" | "feedback" | "staff";
type RequestRecordType = PrivacyRequestInput["recordType"];
type RequestType = "access" | "correction" | "delete" | "anonymize" | "offboard" | "revoke_token";

export function PrivacyManagement({ session, localDevelopment }: Props) {
  return localDevelopment
    ? <SyntheticPrivacyManagement session={session} />
    : <ProtectedPrivacyPreview session={session} />;
}

function SyntheticPrivacyManagement({ session }: { session: AdminSession }) {
  const [data, setData] = useState<PrivacyAdminResponse | null>(null);
  const [recordType, setRecordType] = useState<RecordType>("reservation");
  const [requestRecordType, setRequestRecordType] = useState<RequestRecordType>("reservation");
  const [requestType, setRequestType] = useState<RequestType>("access");
  const [targetId, setTargetId] = useState("");
  const [correctionValue, setCorrectionValue] = useState("");
  const [policyType, setPolicyType] = useState<RecordType>("reservation");
  const [policyDays, setPolicyDays] = useState("");
  const [purpose, setPurpose] = useState("Synthetic development policy only");
  const [holdReason, setHoldReason] = useState("legal_review");
  const [exceptionReason, setExceptionReason] = useState("operational_need");
  const [exceptionExpiry, setExceptionExpiry] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<unknown>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [restoreCursor, setRestoreCursor] = useState<string | null>(null);
  const openedNotification = useRef(false);

  async function refresh() {
    setError("");
    try { setData(await getPrivacyManagement()); }
    catch { setError("ไม่สามารถอ่านข้อมูลความเป็นส่วนตัวได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
  }

  useEffect(() => {
    let active = true;
    void getPrivacyManagement().then((next) => { if (active) setData(next); })
      .catch(() => { if (active) setError("ไม่สามารถอ่านข้อมูลความเป็นส่วนตัวได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const requestId = new URLSearchParams(window.location.search).get("request");
    if (!requestId || openedNotification.current) return;
    openedNotification.current = true;
    void getPrivacyRequest(requestId).then(setDetail).catch(() => setError("เปิดคำขอจาก notification ไม่ได้"));
  }, []);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setNotice(""); setResult(null);
    try { setResult(await action()); setNotice(success); await refresh(); }
    catch { setError("รายการนี้ไม่สำเร็จ ข้อมูลเดิมยังคงอยู่ ตรวจสถานะแล้วลองใหม่ได้"); }
    finally { setBusy(false); }
  }

  function allowedRequestTypes(type: RequestRecordType): RequestType[] {
    return type === "reservation" ? ["access", "correction", "delete", "anonymize", "revoke_token"]
      : type === "feedback" ? ["access", "correction", "delete", "anonymize"]
        : type === "staff" ? ["access", "correction", "offboard"] : ["access"];
  }

  function changeRequestRecordType(type: RequestRecordType) {
    setRequestRecordType(type);
    setRequestType(allowedRequestTypes(type)[0]!);
    setCorrectionValue("");
  }

  function buildRequest(): PrivacyRequestInput {
    let correction: Record<string, string | null> | undefined;
    if (requestType === "correction") {
      if (requestRecordType === "reservation") correction = { guestName: correctionValue };
      else if (requestRecordType === "feedback") correction = { comment: correctionValue };
      else if (requestRecordType === "staff") correction = { displayName: correctionValue };
      else throw new Error("Payment evidence supports access requests only.");
    }
    return PrivacyRequestInputSchema.parse({ idempotencyKey: crypto.randomUUID(), requestType, recordType: requestRecordType, targetId: targetId.trim(), correction });
  }

  return <section className="admin-view privacy-view">
    <header className="admin-page-heading"><p className="admin-kicker">เจ้าของร้านเท่านั้น · ข้อมูลสังเคราะห์ในสภาพแวดล้อมพัฒนา</p><h1>Privacy &amp; Data</h1>
      <p>จัดการคำขอเข้าถึง แก้ไข ลบ หรือทำข้อมูลนิรนาม พร้อมตรวจ policy, legal hold และการกระทบยอดหลัง restore</p></header>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {data && <>
      <div className="privacy-summary">
        <article className="admin-panel"><span>นโยบายครบ 3 ประเภท</span><strong>{data.retention.configured ? "พร้อมในข้อมูลสังเคราะห์" : "ยังไม่ครบ"}</strong></article>
        <article className="admin-panel"><span>สิทธิ์เปิดใช้ข้อมูลจริง</span><strong>{data.policyActivationAllowed ? "ตรวจจากนโยบายและ environment" : "ปิดอยู่ · ต้องอนุมัตินโยบายก่อน"}</strong></article>
        <article className="admin-panel"><span>eligible ตามนโยบายทดสอบ</span><strong>{Object.values(data.retention.eligibleCounts).reduce((sum, count) => sum + count, 0)} รายการ</strong></article>
      </div>
      <section className="admin-panel privacy-panel" aria-labelledby="employee-retention-title">
        <div><h2 id="employee-retention-title">Employee retention disposition</h2>
          <p>รายการสังเคราะห์เท่านั้น · รูปแทนที่ครบ 30 วัน, รูปพนักงานลาออกครบ 90 วัน และ metadata ครบ 365 วัน ต้องให้ owner สั่งดำเนินการเอง · legal hold ที่ active จะบล็อก</p></div>
        <h3>Private employee photos</h3>
        <div className="privacy-policy-list" aria-live="polite">{data.retention.employeePhotos.length === 0 && <p>ไม่มีรูปพนักงานสังเคราะห์</p>}
          {data.retention.employeePhotos.map((photo) => <article key={photo.photoId}>
            <strong>{photo.employeeId} · {photo.reasonCode ?? "ยังไม่มีวันเริ่มเก็บรักษา"}</strong>
            <span>{photo.dispositionStatus === "disposed" ? "Disposed" : photo.dispositionStatus === "disposing" ? "Disposition pending" : photo.eligible ? "Eligible for owner review" : "Retained"}</span>
            {photo.eligibleAt && <span>Eligible after {new Date(photo.eligibleAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" })}</span>}
            {photo.activeLegalHold && <span>LEGAL HOLD · disposition blocked</span>}
            {photo.activeException && <span>Retention exception · disposition blocked</span>}
            {photo.dispositionStatus !== "disposed" && photo.eligibleAt && <button className="admin-secondary-button" type="button"
              disabled={busy || (!photo.eligible && photo.dispositionStatus !== "disposing")}
              onClick={() => { if (window.confirm(`Dispose private synthetic photo for ${photo.employeeId}?`)) {
                void run(() => disposeEmployeePhoto(photo.photoId, photo.eligibleAt!, session.csrfToken), "Disposed the private synthetic employee photo");
              } }}>Dispose photo</button>}
          </article>)}
        </div>
        <h3>Former employee metadata</h3>
        <div className="privacy-policy-list" aria-live="polite">{data.retention.employeeMetadata.length === 0 && <p>ไม่มี metadata พนักงานสังเคราะห์ที่ลาออก</p>}
          {data.retention.employeeMetadata.map((employee) => <article key={employee.employeeRecordId}>
            <strong>{employee.employeeId} · staff metadata 365 days after resignation</strong>
            <span>{employee.dispositionStatus === "disposed" ? "Minimized" : employee.eligible ? "Eligible for owner review" : "Retained"}</span>
            <span>Eligible after {new Date(employee.eligibleAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" })}</span>
            {employee.activeLegalHold && <span>LEGAL HOLD · minimization blocked</span>}
            {employee.activeException && <span>Retention exception · minimization blocked</span>}
            {employee.dispositionStatus === "retained" && <button className="admin-secondary-button" type="button"
              disabled={busy || !employee.eligible}
              onClick={() => { if (window.confirm(`Minimize synthetic staff metadata for ${employee.employeeId}? The account will be disabled and identifying fields will be redacted.`)) {
                void run(() => minimizeFormerEmployeeMetadata(employee.employeeRecordId, employee.eligibleAt, session.csrfToken), "Minimized synthetic former-employee metadata");
              } }}>Minimize metadata</button>}
          </article>)}
        </div>
      </section>
      <section className="admin-panel privacy-panel" aria-labelledby="privacy-inventory-title">
        <div><h2 id="privacy-inventory-title">Data inventory &amp; purpose</h2><p>Retention values shown here are synthetic test values and are not a legal or owner policy.</p></div>
        <div className="privacy-policy-list">{data.inventory.map((item) => {
          const policy = data.policies.find((candidate) => candidate.recordType === item.recordType && candidate.state === "active");
          const retention = item.retentionClass === "manual_owner_disposition"
            ? "Manual owner disposition; an active legal hold blocks disposal."
            : policy ? `${policy.retentionDays ?? "ยังไม่กำหนด"} days${policy.isSynthetic ? " · synthetic" : ""}` : "Owner/legal-approved retention policy required; no duration is set.";
          return <article key={item.id} data-record-type={item.recordType}><strong>{item.recordType}</strong><span>{item.purpose}</span>
            <span>Access class: {accessClassLabel[item.accessClass]}</span>
            <span>Retention class: {retention}</span>
            <span>{item.containsPersonalData ? "มีข้อมูลส่วนบุคคล" : "ไม่มีข้อมูลส่วนบุคคล"}</span></article>;
        })}</div>
        <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); void run(async () => {
          const drafted = await draftRetentionPolicy({ recordType: policyType, purpose, retentionDays: policyDays ? Number(policyDays) : null }, session.csrfToken);
          return drafted;
        }, "บันทึก policy draft แล้ว · ยังไม่ใช่นโยบายสำหรับ production"); }}>
          <label>ประเภทข้อมูล<select value={policyType} onChange={(event) => setPolicyType(event.target.value as RecordType)}><option value="reservation">Reservation</option><option value="feedback">Feedback</option><option value="staff">Staff</option></select></label>
          <label>ระยะเวลา (วัน) · ปล่อยว่างหากยังไม่ตัดสิน<input inputMode="numeric" type="number" min="1" max="36500" value={policyDays} onChange={(event) => setPolicyDays(event.target.value)} /></label>
          <label className="privacy-wide">วัตถุประสงค์<textarea maxLength={240} value={purpose} onChange={(event) => setPurpose(event.target.value)} required /></label>
          <div className="admin-form-actions privacy-wide"><button className="admin-secondary-button" disabled={busy}>บันทึก policy draft</button></div>
        </form>
        <div className="privacy-policy-list">{data.policies.filter((policy) => policy.state === "draft").map((policy) => <article key={policy.id}>
          <strong>{policy.recordType} · draft</strong><span>{policy.purpose}</span><span>{policy.retentionDays ?? "ระยะเวลาไม่ได้กำหนด"}</span>
          <button className="admin-secondary-button" type="button" disabled={busy || policy.retentionDays === null} onClick={() => void run(
            () => activateRetentionPolicy(policy.id, policy.revision, session.csrfToken), "เปิดใช้นโยบายแล้วในขอบเขต environment นี้")}>Activate</button>
        </article>)}</div>
      </section>

      <section className="admin-panel privacy-panel" aria-labelledby="privacy-request-title">
        <div><h2 id="privacy-request-title">Data request queue</h2><p>ยืนยันตัวตนผ่านช่องทางเดิมก่อนอนุมัติ การตรวจสอบนี้บันทึกผลและวิธี ไม่เก็บหลักฐานระบุตัวตนเพิ่ม</p></div>
        <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); void run(async () => {
          const created = await createPrivacyRequest(buildRequest(), session.csrfToken); setTargetId(""); setCorrectionValue(""); return created;
        }, "เพิ่มคำขอในคิวแล้ว"); }}>
          <label>ประเภทข้อมูล<select value={requestRecordType} onChange={(event) => changeRequestRecordType(event.target.value as RequestRecordType)}><option value="reservation">Reservation</option><option value="feedback">Feedback</option><option value="staff">Staff account</option><option value="payment_evidence">Payment evidence metadata (no image)</option></select></label>
          <label>การดำเนินการ<select value={requestType} onChange={(event) => setRequestType(event.target.value as RequestType)}>{allowedRequestTypes(requestRecordType).map((type) => <option key={type} value={type}>{requestName[type]}</option>)}</select></label>
          <label className="privacy-wide">Record ID<input value={targetId} onChange={(event) => setTargetId(event.target.value)} maxLength={80} required autoComplete="off" /></label>
          {requestType === "correction" && <label className="privacy-wide">ค่าที่ลูกค้าขอให้แก้<input value={correctionValue} onChange={(event) => setCorrectionValue(event.target.value)} maxLength={1000} required /></label>}
          <div className="admin-form-actions privacy-wide"><button className="admin-primary-button" disabled={busy || !targetId.trim()}>เพิ่มคำขอ</button></div>
        </form>
        <div className="privacy-request-list" aria-live="polite">{data.requests.length === 0 && <p>ยังไม่มีคำขอ</p>}
          {data.requests.map((request) => <article key={request.id}>
            <div><strong>{requestName[request.requestType]} · {request.recordType}</strong><span>{request.targetReference ? `record ${request.targetReference}` : "target ถูกล้างหลังดำเนินการ"}</span>
              <span>{request.status} · identity {request.identityStatus}{request.legalHold ? " · LEGAL HOLD" : ""}</span>
              <small>{new Date(request.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · rev {request.revision}</small></div>
            <div className="privacy-actions">
              <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void getPrivacyRequest(request.id).then(setDetail).catch(() => setError("อ่านรายละเอียดคำขอไม่ได้"))}>รายละเอียด</button>
              {request.status === "open" && request.identityStatus === "pending" && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void run(() => verifyPrivacyRequest(request.id, { expectedRevision: request.revision, result: "verified", method: "existing_channel" }, session.csrfToken), "บันทึกผลตรวจตัวตนแล้ว")}>ยืนยันผ่านช่องทางเดิม</button>}
              {request.status === "open" && request.identityStatus === "verified" && <>
                <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void run(() => resolvePrivacyRequest(request.id, { expectedRevision: request.revision, decision: "deny", reasonCode: "declined" }, session.csrfToken), "ปฏิเสธคำขอแล้ว")}>ปฏิเสธ</button>
                <button className="admin-primary-button" type="button" disabled={busy} onClick={() => void run(() => resolvePrivacyRequest(request.id, { expectedRevision: request.revision, decision: "approve" }, session.csrfToken), "อนุมัติแล้ว · ตรวจรายละเอียดก่อน execute")}>อนุมัติ</button>
              </>}
              {request.status === "approved" && <button className="admin-primary-button" type="button" disabled={busy} onClick={() => void run(() => executePrivacyRequest(request.id, request.revision, session.csrfToken), "ดำเนินการตามคำขอแล้ว")}>Execute</button>}
            </div>
          </article>)}
        </div>
        {detail && <section className="privacy-detail" aria-labelledby="privacy-detail-title"><div className="privacy-detail-heading"><h3 id="privacy-detail-title">Request detail</h3><button className="admin-secondary-button" type="button" onClick={() => setDetail(null)}>ปิดรายละเอียด</button></div>
          <p>{requestName[String(detail.requestType) as RequestType]} · {String(detail.recordType)} · {String(detail.status)} · rev {String(detail.revision)}</p>
          {detail.correction !== null && <pre>{JSON.stringify(detail.correction, null, 2)}</pre>}
          {result !== null && <pre aria-label="ผลลัพธ์คำขอที่ได้รับอนุมัติ">{JSON.stringify(result, null, 2)}</pre>}
        </section>}
      </section>

      <section className="admin-panel privacy-panel" aria-labelledby="privacy-hold-title">
        <div><h2 id="privacy-hold-title">Legal holds &amp; retention exceptions</h2><p>การพักข้อมูลต้องมีเหตุผลที่ควบคุมได้และผู้อนุมัติที่ตรวจสอบย้อนหลังได้</p></div>
        <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); void run(() => createPrivacyHold({ recordType, recordId: targetId.trim(), reasonCode: holdReason }, session.csrfToken), "เพิ่ม legal hold แล้ว"); }}>
          <label>Record type<select value={recordType} onChange={(event) => setRecordType(event.target.value as RecordType)}><option value="reservation">Reservation</option><option value="feedback">Feedback</option><option value="staff">Staff</option></select></label>
          <label>Reason<select value={holdReason} onChange={(event) => setHoldReason(event.target.value)}><option value="legal_review">Legal review</option><option value="dispute">Dispute</option><option value="regulatory_request">Regulatory request</option><option value="other">Other</option></select></label>
          <label className="privacy-wide">Record ID<input value={targetId} onChange={(event) => setTargetId(event.target.value)} maxLength={80} required /></label>
          <div className="admin-form-actions privacy-wide"><button className="admin-secondary-button" disabled={busy}>เพิ่ม legal hold</button></div>
        </form>
        <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); void run(() => createRetentionException({ recordType, recordId: targetId.trim(), reasonCode: exceptionReason, expiresAt: exceptionExpiry ? new Date(exceptionExpiry).toISOString() : null }, session.csrfToken), "เพิ่ม retention exception แล้ว"); }}>
          <label>Reason<select value={exceptionReason} onChange={(event) => setExceptionReason(event.target.value)}><option value="operational_need">Operational need</option><option value="legal_review">Legal review</option><option value="dispute">Dispute</option><option value="other">Other</option></select></label>
          <label>หมดอายุ (ไม่บังคับ)<input type="datetime-local" value={exceptionExpiry} onChange={(event) => setExceptionExpiry(event.target.value)} /></label>
          <div className="admin-form-actions privacy-wide"><button className="admin-secondary-button" disabled={busy || !targetId.trim()}>เพิ่ม retention exception</button></div>
        </form>
        <div className="privacy-policy-list">{data.holds.map((hold) => <article key={hold.id}><strong>{hold.recordType} · {hold.reasonCode}</strong><span>record {hold.recordId}</span><span>{hold.active ? "Active hold" : "Lifted"}</span><span>rev {hold.revision}</span>{hold.active && <button className="admin-secondary-button" disabled={busy} onClick={() => void run(() => liftPrivacyHold(hold.id, hold.revision, session.csrfToken), "ยกเลิก hold แล้ว")}>ยกเลิก hold</button>}</article>)}</div>
        <div className="privacy-policy-list">{data.exceptions.map((item) => <article key={item.id}><strong>{item.recordType} · {item.reasonCode}</strong><span>{item.expiresAt ? `ถึง ${item.expiresAt}` : "ไม่กำหนดวันหมดอายุ"}</span><span>{item.active ? "Active" : "Revoked"}</span>{item.active && <button className="admin-secondary-button" disabled={busy} onClick={() => void run(() => revokeRetentionException(item.id, item.revision, session.csrfToken), "ยกเลิก exception แล้ว")}>ยกเลิก exception</button>}</article>)}</div>
      </section>
      <section className="admin-panel privacy-panel"><div><h2>Backup restore reconciliation</h2><p>ก่อนเปิดระบบหลัง restore ให้เทียบ append-only privacy ledger ใน private R2 กับฐานข้อมูลที่กู้คืน</p></div>
        <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => {
          if (window.confirm("ดำเนินการกับข้อมูลสังเคราะห์ในหน้าปัจจุบันของ privacy ledger หรือไม่? หากยังมีหน้าถัดไป ให้กดต่อเพื่อดำเนินการต่อ")) {
            void run(async () => {
              const reconciled = await reconcileRestoredPrivacyData(session.csrfToken, restoreCursor);
              setRestoreCursor(reconciled.paymentEvidence.nextCursor);
              return reconciled;
            }, "ตรวจสอบหน้า privacy ledger แล้ว");
          }
        }}>{restoreCursor ? "Continue restore reconciliation" : "Run restore reconciliation"}</button>
      </section>
    </>}
  </section>;
}

const requestName: Record<RequestType, string> = {
  access: "Data access", correction: "Correction", delete: "Deletion", anonymize: "Anonymization", offboard: "Staff offboarding", revoke_token: "Status token revocation",
};

const accessClassLabel: Record<PrivacyAdminResponse["inventory"][number]["accessClass"], string> = {
  reservation_roles: "Role-scoped reservation access",
  feedback_roles: "Role-scoped feedback review",
  employee_owner_manager: "Owner/manager employee access",
  reception_upload_owner_manager_review: "Reception upload; owner/manager review; private storage",
};

function ProtectedPrivacyPreview({ session }: { session: AdminSession }) {
  const [data, setData] = useState<ProtectedPrivacyRetentionPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void getProtectedPrivacyRetentionPreview(session.csrfToken).then((preview) => {
      if (!cancelled) setData(preview);
    }).catch(() => {
      if (!cancelled) {
        setData(null);
        setError("ไม่สามารถอ่าน protected privacy preview ได้ ไม่มีการโหลดข้อมูลสังเคราะห์แทน โปรดตรวจสิทธิ์และสถานะการเปิดใช้ แล้วลองอีกครั้ง");
      }
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [session.csrfToken]);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try { setData(await getProtectedPrivacyRetentionPreview(session.csrfToken)); }
    catch {
      setData(null);
      setError("ไม่สามารถอ่าน protected privacy preview ได้ ไม่มีการโหลดข้อมูลสังเคราะห์แทน โปรดตรวจสิทธิ์และสถานะการเปิดใช้ แล้วลองอีกครั้ง");
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, [session.csrfToken]);

  return <section className="admin-view privacy-view">
    <header className="admin-page-heading">
      <p className="admin-kicker">Protected · retention review</p>
      <h1>Privacy &amp; Data</h1>
      <p>ตรวจจำนวนระเบียนที่เข้าเกณฑ์โดยไม่ลบข้อมูล และจัดการนโยบาย feedback เฉพาะเมื่อได้รับสิทธิ์ ไม่มีการสลับไปใช้ข้อมูลสังเคราะห์เมื่ออ่านไม่สำเร็จ</p>
    </header>
    <section className="admin-panel privacy-panel" aria-labelledby="protected-retention-title">
      <div className="privacy-detail-heading">
        <div><h2 id="protected-retention-title">Retention eligibility preview</h2>
          <p>ตรวจจำนวน reservation และ feedback ที่เข้าเกณฑ์ตาม policy ล่าสุด โดยไม่ดำเนินการกับระเบียน</p></div>
        <button className="admin-secondary-button" type="button" onClick={() => void load()} disabled={loading || busy}>
          {loading || busy ? "กำลังตรวจสอบ…" : "Refresh preview"}
        </button>
      </div>
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {loading && <p role="status">กำลังอ่าน protected preview…</p>}
      {!loading && !data && !error && <p>ไม่มีข้อมูล preview ที่โหลดได้</p>}
      {data && <>
        <p className="admin-success" role="status">Retention preview · ตรวจเมื่อ {new Date(data.asOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · ไม่มีการลบข้อมูล</p>
        <div className="privacy-summary">
          <article className="admin-panel"><span>ขอบเขต</span><strong>Actual · {data.environment}</strong></article>
          <article className="admin-panel"><span>การดำเนินการ</span><strong>Preview only</strong></article>
          <article className="admin-panel"><span>มีการลบหรือไม่</span><strong>{data.deletionPerformed ? "ใช่" : "ไม่มี"}</strong></article>
        </div>
        <div className="privacy-policy-list" aria-live="polite">
          {data.records.map((record) => <article key={record.recordType}>
            <strong>{record.recordType === "reservation" ? "Reservations" : "Customer feedback"}</strong>
            <span>Policy: {retentionPolicyStatus[record.policyStatus]}</span>
            <span>Revision: {record.policyRevision ?? "not configured"}</span>
            <span>Retention: {record.retentionDays === null ? "not configured" : `${record.retentionDays} days`}</span>
            <span>Eligible records: {record.eligibleCount}</span>
          </article>)}
        </div>
        <section aria-labelledby="protected-retention-exclusions">
          <h3 id="protected-retention-exclusions">Excluded from this preview</h3>
          <ul>
            <li>Payment evidence: owner-manual disposition review after 360 days; this screen never deletes evidence.</li>
            <li>Financial records: excluded until the legal retention policy is approved.</li>
            <li>Employee photos: eligibility is listed in roster history; manual owner disposition is available only when protected privacy is enabled.</li>
            <li>Employee metadata: excluded pending actual metadata lifecycle acceptance.</li>
          </ul>
        </section>
      </>}
    </section>
    {session.user.role === "owner" && <FeedbackRetentionPolicies key={session.csrfToken} session={session} onChanged={load} />}
    <p className="admin-alert" role="note">การอนุมัติด้านกฎหมาย การเปิดใช้นโยบายจริง และ production retention ยังคงรอการยืนยันจาก owner แยกต่างหาก</p>
  </section>;
}

function FeedbackRetentionPolicies({ session, onChanged }: { session: AdminSession; onChanged: () => Promise<void> }) {
  const [data, setData] = useState<FeedbackRetentionManagement | null>(null);
  const [purpose, setPurpose] = useState("");
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = useRef(true);
  const mounted = useRef(false);
  useEffect(() => {
    let cancelled = false;
    mounted.current = true;
    void getFeedbackRetentionPolicies().then((next) => { if (!cancelled) setData(next); })
      .catch(() => { if (!cancelled) setError("นโยบาย feedback ไม่พร้อมใช้งาน โปรดตรวจสอบสิทธิ์และการเปิดใช้ / Feedback policy access unavailable."); })
      .finally(() => { if (!cancelled) { locked.current = false; setBusy(false); } });
    return () => { cancelled = true; mounted.current = false; };
  }, []);
  async function run(action?: () => Promise<unknown>, success?: string) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(""); setNotice("");
    try {
      if (action) { await action(); if (mounted.current) setNotice(success ?? "Saved."); }
    } catch {
      if (mounted.current) setError("ไม่สามารถยืนยันผลการบันทึกได้ โปรดตรวจสอบสถานะล่าสุดก่อนลองใหม่ / Action not confirmed; review the latest state.");
    }
    try {
      const next = await getFeedbackRetentionPolicies();
      if (mounted.current) { setData(next); if (action) void onChanged(); }
    } catch {
      if (mounted.current) { setData(null); setError("ไม่สามารถอ่านสถานะล่าสุดได้ / Latest policy state unavailable."); }
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const active = data?.policies.find((policy) => policy.state === "active");
  return <section className="admin-panel privacy-panel" aria-labelledby="feedback-retention-policy-title">
    <div className="privacy-detail-heading"><div>
      <h2 id="feedback-retention-policy-title">นโยบายเก็บรักษา feedback / Feedback retention</h2>
      <p>เฉพาะข้อมูลจริงและเจ้าของร้านที่ได้รับสิทธิ์ ไม่ใช้ค่าเริ่มต้นสังเคราะห์หรืออนุมัติการลบข้อมูล / Actual-scope owner policy only; no deletion.</p>
    </div><button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void run()}>Refresh policies</button></div>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {busy && <p role="status">กำลังดำเนินการ / Loading…</p>}
    {data && <>
      <p>{data.activationAllowed ? "เปิดให้เจ้าของยืนยันนโยบาย / Approval gate enabled." : "ยังไม่อนุมัตินโยบายด้านความเป็นส่วนตัว / Owner/legal approval required before activation."}</p>
      <p>Active policy: {active ? `${active.retentionDays ?? "not configured"} days · rev ${active.revision}` : "not configured"} · Eligible records (estimate): {data.eligibleCount ?? "not configured"}</p>
      <form className="admin-form-grid" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await draftFeedbackRetentionPolicy({ purpose, retentionDays: days === "" ? null : Number(days) }, session.csrfToken);
          if (mounted.current) { setPurpose(""); setDays(""); }
        }, "บันทึกร่างแล้ว / Draft saved; not active.");
      }}>
        <label className="privacy-wide">วัตถุประสงค์ / Purpose<textarea value={purpose} onChange={(event) => setPurpose(event.target.value)} required maxLength={240} disabled={busy} /></label>
        <label>ระยะเวลา (วัน) / Days<input type="number" min="1" max="36500" step="1" value={days} onChange={(event) => setDays(event.target.value)} disabled={busy} /></label>
        <div className="admin-form-actions privacy-wide"><button className="admin-secondary-button" disabled={busy || !purpose.trim()}>Save draft</button></div>
      </form>
      <div className="privacy-policy-list" aria-live="polite">
        {data.policies.length === 0 && <p>ยังไม่มีนโยบาย feedback / No feedback policies.</p>}
        {data.policies.map((policy) => <article key={policy.id}>
          <strong>{policy.state} · rev {policy.revision}</strong><span>{policy.purpose}</span>
          <span>{policy.retentionDays === null ? "not configured" : `${policy.retentionDays} days`}</span>
          {policy.approvedAt && <span>Approved: {new Date(policy.approvedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</span>}
          {policy.state === "draft" && <button className="admin-primary-button" type="button" disabled={busy || !data.activationAllowed || policy.retentionDays === null} onClick={() => {
            if (window.confirm(`Activate this ${policy.retentionDays}-day feedback policy${active ? ` and retire the current ${active.retentionDays}-day policy` : ""}? Confirm only after owner/legal review. No records will be deleted.`)) {
              void run(() => activateFeedbackRetentionPolicy(policy.id, { expectedRevision: policy.revision, expectedActive: active ? { id: active.id, revision: active.revision } : null, confirmed: true }, session.csrfToken), "Activated approved feedback policy. No records deleted.");
            }
          }}>Activate approved policy</button>}
          {policy.state !== "retired" && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => {
            if (window.confirm(policy.state === "active" ? "Retire this active feedback policy? New feedback intake will become unconfigured. Existing records will not be deleted." : "Retire this draft?")) {
              void run(() => retireFeedbackRetentionPolicy(policy.id, { expectedRevision: policy.revision, confirmed: true }, session.csrfToken), "Policy retired. No records deleted.");
            }
          }}>Retire policy</button>}
        </article>)}
      </div>
      <p>แสดงสูงสุด 100 นโยบาย (active ก่อน) / Up to 100 policies, active first. Legal holds and retention exceptions remain in force. Customer rights requests and disposition are not enabled by this workspace.</p>
    </>}
  </section>;
}

const retentionPolicyStatus: Record<ProtectedPrivacyRetentionPreview["records"][number]["policyStatus"], string> = {
  missing: "ยังไม่มีนโยบาย",
  draft: "Draft · ยังไม่เปิดใช้",
  active: "Active ในขอบเขตนี้",
  retired: "Retired",
};
