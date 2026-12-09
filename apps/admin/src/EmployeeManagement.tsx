import { useEffect, useMemo, useState } from "react";
import type { AdminEmployee, AdminSession, EmployeeClassification } from "../../../packages/contracts/src";
import { createAdminEmployee, disposeAdminEmployeePhoto, getAdminEmployeeHistory, getAdminEmployees, updateAdminEmployee, uploadAdminEmployeePhoto } from "../../../src/client/employees-api";
import { releaseExpiredEmployeeId, requestProtectedManagerEmailChange, startEmployeePinSetup, startProtectedEmployeePinSetup } from "../../../src/client/admin-api";

type EmployeeDraft = Omit<AdminEmployee, "id" | "employeeId" | "userId" | "supervisorUserId" | "accessStatus" | "pinSetupStatus" | "pinSetupExpiresAt" | "profilePhotoUploadedAt" | "revision">;
type EmployeeHistory = Awaited<ReturnType<typeof getAdminEmployeeHistory>>;
const classificationNames: Record<EmployeeClassification, string> = { S: "ผู้จัดส่งอาหาร", R: "พนักงานต้อนรับ", C: "พ่อครัว", M: "ผู้จัดการ", O: "เจ้าของ" };
const statusNames: Record<AdminEmployee["employmentStatus"], string> = { active: "ปฏิบัติงาน", sick_leave: "ลาป่วย", vacation_leave: "ลาพัก", resigned: "พ้นสภาพ", suspended: "พักงาน" };
const prefixes: EmployeeClassification[] = ["S", "R", "C", "M", "O"];
const statuses: AdminEmployee["employmentStatus"][] = ["active", "sick_leave", "vacation_leave", "resigned", "suspended"];
const blankDraft: EmployeeDraft = { classification: "R", fullName: "", nickname: null, email: "", phone: null, position: "", employmentStartedOn: null, internalNotes: null, employmentStatus: "active" };

export function EmployeeManagement({ session }: { session: AdminSession }) {
  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [draft, setDraft] = useState<EmployeeDraft>(blankDraft);
  const [edits, setEdits] = useState<Record<string, EmployeeDraft>>({});
  const [histories, setHistories] = useState<Record<string, EmployeeHistory>>({});
  const [photoConsent, setPhotoConsent] = useState<Record<string, boolean>>({});
  const [synthetic, setSynthetic] = useState<boolean | null>(null);
  const [photoWriteEnabled, setPhotoWriteEnabled] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [setupCode, setSetupCode] = useState<{ employeeId: string; code: string; expiresAt: string } | null>(null);
  const owner = session.user.role === "owner";
  const canWriteEmployees = session.capabilities.includes("*") || session.capabilities.includes("employees:write");

  async function reload() {
    const result = await getAdminEmployees();
    setEmployees(result.employees);
    setSynthetic(result.synthetic);
    setPhotoWriteEnabled(result.photoWriteEnabled);
    setEdits(Object.fromEntries(result.employees.map((employee) => [employee.id, toDraft(employee)])));
  }

  useEffect(() => {
    let active = true;
    void getAdminEmployees().then((result) => {
      if (!active) return;
      setEmployees(result.employees);
      setSynthetic(result.synthetic);
      setPhotoWriteEnabled(result.photoWriteEnabled);
      setEdits(Object.fromEntries(result.employees.map((employee) => [employee.id, toDraft(employee)])));
    }).catch(() => { if (active) setError("โหลดรายชื่อพนักงานไม่ได้ ตรวจสอบสิทธิ์และลองอีกครั้ง"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return employees.filter((employee) => !term || [employee.employeeId, employee.fullName, employee.nickname, employee.email, employee.position]
      .some((value) => value?.toLocaleLowerCase().includes(term)));
  }, [employees, query]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const result = await createAdminEmployee(draft, session.csrfToken);
      await reload(); setDraft(blankDraft); setNotice(synthetic
        ? `เพิ่มข้อมูลพนักงาน ${result.employeeId} แล้ว · ตั้ง PIN ได้ภายในหนึ่งวัน`
        : `เพิ่มข้อมูลพนักงาน ${result.employeeId} แล้ว · ยังไม่มีการเปิดบัญชีหรือส่งอีเมล`);
    } catch { setError("บันทึกข้อมูลไม่ได้ ตรวจสอบอีเมล การจัดประเภท และสิทธิ์ของบัญชี"); }
    finally { setBusy(false); }
  }

  async function save(employee: AdminEmployee) {
    const value = edits[employee.id]; if (!value) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await updateAdminEmployee(employee.id, { ...value, expectedRevision: employee.revision }, session.csrfToken);
      await reload(); setNotice(`บันทึก ${result.employeeId} แล้ว · revision ${result.revision}`);
    } catch { setError("ข้อมูลเปลี่ยนแล้วหรืออีเมลซ้ำ โหลดรายการล่าสุดก่อนลองอีกครั้ง"); }
    finally { setBusy(false); }
  }

  async function uploadPhoto(employee: AdminEmployee, file?: File) {
    if (!file) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await uploadAdminEmployeePhoto(employee.id, file, session.csrfToken);
      await reload();
      setPhotoConsent((current) => ({ ...current, [employee.id]: false }));
      setNotice(`อัปเดตรูปโปรไฟล์ส่วนตัวของ ${employee.employeeId} แล้ว`);
    } catch { setError("อัปโหลดรูปไม่ได้ ตรวจสอบรูปภาพ ขนาดไม่เกิน 5 MB และสิทธิ์ของบัญชี"); }
    finally { setBusy(false); }
  }

  async function showHistory(employee: AdminEmployee) {
    setError("");
    try {
      const result = await getAdminEmployeeHistory(employee.id);
      setHistories((current) => ({ ...current, [employee.id]: result }));
    }
    catch { setError("โหลดประวัติพนักงานและรูปภาพไม่ได้"); }
  }

  async function disposePhoto(employee: AdminEmployee, photo: NonNullable<EmployeeHistory["profilePhotos"][number]>) {
    const prompt = photo.dispositionStatus === "disposing"
      ? "การดำเนินการก่อนหน้ายังไม่เสร็จ ยืนยันให้ลองดำเนินการส่วนที่ค้างต่อหรือไม่?"
      : "ยืนยันลบไฟล์รูปส่วนตัวที่เข้าเกณฑ์นี้หรือไม่? ประวัติการดำเนินการจะยังคงอยู่";
    if (!photo.eligible || !photo.eligibilityAt || !window.confirm(prompt)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await disposeAdminEmployeePhoto(photo.photoId, photo.eligibilityAt, session.csrfToken);
      const [employeesResult, history] = await Promise.all([getAdminEmployees(), getAdminEmployeeHistory(employee.id)]);
      setEmployees(employeesResult.employees);
      setSynthetic(employeesResult.synthetic);
      setPhotoWriteEnabled(employeesResult.photoWriteEnabled);
      setHistories((current) => ({ ...current, [employee.id]: history }));
      setNotice("ดำเนินการกับรูปตามอายุการเก็บรักษาที่อนุมัติแล้ว และบันทึกประวัติไว้");
    } catch { setError("ดำเนินการไม่ได้ รูปอาจมี legal hold หรือมีการเปลี่ยนแปลง กรุณาโหลดประวัติล่าสุด"); }
    finally { setBusy(false); }
  }

  async function openPinSetup(employee: AdminEmployee) {
    setBusy(true); setError(""); setNotice("");
    try {
      const protectedResult = synthetic === false
        ? await startProtectedEmployeePinSetup(employee.id, employee.revision, session.csrfToken)
        : null;
      const result = protectedResult ?? await startEmployeePinSetup(employee.id, employee.revision, session.csrfToken);
      await reload();
      setSetupCode(protectedResult ? { employeeId: protectedResult.employeeId, code: protectedResult.setupCode,
        expiresAt: protectedResult.setupExpiresAt } : null);
      setNotice(protectedResult
        ? "สร้างรหัสตั้งค่า PIN แล้ว แสดงครั้งเดียว ส่งต่อให้พนักงานด้วยวิธีส่วนตัว ห้ามส่งทางอีเมลหรือบันทึกลงระบบอื่น"
        : `เปิดการตั้งค่า PIN สำหรับ ${result.employeeId} ถึง ${new Date(result.setupExpiresAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · session เดิมถูกยกเลิก`);
    } catch { setError("เปิดหรือรีเซ็ตการตั้งค่า PIN ไม่ได้ ตรวจสอบสถานะพนักงานและสิทธิ์ของบัญชี"); }
    finally { setBusy(false); }
  }

  async function releaseExpiredId(employee: AdminEmployee) {
    if (!window.confirm(`ยืนยันคืนรหัส ${employee.employeeId} ที่ไม่เคยเปิดใช้งานให้ระบบจัดสรรใหม่หรือไม่?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await releaseExpiredEmployeeId(employee.id, employee.revision, session.csrfToken);
      await reload(); setNotice(`คืนรหัส ${employee.employeeId} ที่หมดอายุแล้ว`);
    } catch { setError("คืนรหัสไม่ได้ รหัสต้องหมดอายุและบัญชีต้องไม่เคยเปิดใช้งาน"); }
    finally { setBusy(false); }
  }

  async function requestManagerEmailChange(employee: AdminEmployee) {
    const email = edits[employee.id]?.email.trim().toLowerCase();
    if (!email || email === employee.email.trim().toLowerCase()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await requestProtectedManagerEmailChange(employee.id, email, session.csrfToken);
      setNotice("ส่งรหัสยืนยันไปยังอีเมลใหม่แล้ว ระบบจะเปลี่ยนอีเมลบัญชีเมื่อยืนยันรหัสสำเร็จเท่านั้น");
    } catch { setError("ขอเปลี่ยนอีเมลไม่ได้ ตรวจสอบอีเมลเดิม สถานะบัญชี และการตั้งค่าการส่งอีเมลที่ได้รับอนุมัติ"); }
    finally { setBusy(false); }
  }

  return <section className="admin-view admin-employee-management">
    <header className="admin-page-heading"><p className="admin-kicker">บุคลากร · {synthetic === null ? "กำลังตรวจสอบพื้นที่" : synthetic ? "local synthetic roster" : "protected actual roster"}</p><h1>พนักงาน</h1><p>{synthetic === false
      ? "จัดการทะเบียนพนักงานจริงผ่านบัญชีที่ได้รับการป้องกัน การตั้ง PIN ต้องใช้รหัสครั้งเดียวและตรวจสอบสิทธิ์ซ้ำที่เซิร์ฟเวอร์"
      : "จัดการทะเบียนข้อมูลสังเคราะห์ในเครื่องพัฒนา"}</p></header>
    {synthetic !== null && <p className="admin-form-warning">{synthetic
      ? "พนักงานใหม่มีเวลาหนึ่งวันเพื่อตั้ง PIN ด้วยรหัสเริ่มต้น 000000 และยืนยัน PIN ส่วนตัวสองครั้ง การยกเลิกหรือเปลี่ยนสิทธิ์จะเพิกถอน session ทันที ไม่มีการส่งอีเมลจริง"
      : "ข้อมูลจริงแยกจากชุดสังเคราะห์ รหัสตั้งค่า PIN จะสร้างเมื่อผู้มีสิทธิ์ร้องขอ แสดงครั้งเดียว และไม่ส่งทางอีเมล; ผู้จัดการต้องยืนยันอีเมลที่ลงทะเบียนก่อนลงชื่อเข้าใช้"}</p>}
    {setupCode && <aside className="admin-form-warning" role="status" aria-live="polite">
      <strong>รหัสตั้งค่า PIN แบบใช้ครั้งเดียวสำหรับ {setupCode.employeeId}</strong>
      <code className="employee-pin-setup-code">{setupCode.code}</code>
      <p>หมดอายุ {new Date(setupCode.expiresAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}. ส่งต่อให้พนักงานโดยตรง อย่าบันทึกหรือส่งผ่านช่องทางสาธารณะ</p>
      <button className="admin-secondary-button" type="button" onClick={() => setSetupCode(null)}>ซ่อนรหัส</button>
    </aside>}
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {synthetic !== null && <form className="admin-panel admin-employee-form" onSubmit={(event) => void create(event)}>
      <h2>เพิ่มพนักงาน</h2>
      <div className="admin-form-grid">
        <label>ประเภท<select value={draft.classification} onChange={(event) => setDraft({ ...draft, classification: event.target.value as EmployeeClassification })}>{prefixes.filter((prefix) => owner || ["S", "R", "C"].includes(prefix)).map((prefix) => <option key={prefix} value={prefix}>{prefix} · {classificationNames[prefix]}</option>)}</select></label>
        <label>ตำแหน่ง<input required maxLength={120} value={draft.position} onChange={(event) => setDraft({ ...draft, position: event.target.value })} /></label>
        <label>ชื่อ-นามสกุล<input required maxLength={160} autoComplete="name" value={draft.fullName} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} /></label>
        <label>ชื่อเล่น<input maxLength={80} value={draft.nickname ?? ""} onChange={(event) => setDraft({ ...draft, nickname: event.target.value || null })} /></label>
        <label>อีเมล<input type="email" required maxLength={254} autoComplete="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} /></label>
        <label>โทรศัพท์<input type="tel" maxLength={40} autoComplete="tel" value={draft.phone ?? ""} onChange={(event) => setDraft({ ...draft, phone: event.target.value || null })} /></label>
        <label>วันเริ่มงาน<input type="date" value={draft.employmentStartedOn ?? ""} onChange={(event) => setDraft({ ...draft, employmentStartedOn: event.target.value || null })} /></label>
        <label>สถานะการทำงาน<select value={draft.employmentStatus} onChange={(event) => setDraft({ ...draft, employmentStatus: event.target.value as AdminEmployee["employmentStatus"] })}>{statuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}</select></label>
      </div>
      <label className="admin-employee-notes">บันทึกภายใน<textarea maxLength={1000} rows={3} value={draft.internalNotes ?? ""} onChange={(event) => setDraft({ ...draft, internalNotes: event.target.value || null })} /></label>
      <button className="admin-primary-button" disabled={busy} type="submit">{busy ? "กำลังบันทึก…" : "เพิ่มในทะเบียน"}</button>
    </form>}

    <section className="admin-panel" aria-labelledby="employee-list-heading">
      <div className="admin-section-title"><h2 id="employee-list-heading">ทะเบียนพนักงาน</h2><label>ค้นหา<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="รหัส ชื่อ อีเมล หรือตำแหน่ง" /></label></div>
      {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดทะเบียน…</p> : <div className="admin-employee-list">
        {filtered.map((employee) => {
          const edit = edits[employee.id] ?? toDraft(employee);
          return <details className="admin-employee-card" key={employee.id}>
            <summary><span><strong>{employee.employeeId} · {employee.fullName}</strong><small>{classificationNames[employee.classification]} · {statusNames[employee.employmentStatus]}{synthetic !== null && ` · บัญชี ${accessName(employee.accessStatus)} · PIN ${pinStatusName(employee.pinSetupStatus)}`}</small></span></summary>
            <form className="admin-employee-edit" onSubmit={(event) => { event.preventDefault(); void save(employee); }}>
              {synthetic !== null && <div className="admin-employee-photo">
                {employee.profilePhotoUploadedAt
                  ? <img src={`/api/v1/admin/employees/${encodeURIComponent(employee.id)}/photo?v=${encodeURIComponent(employee.profilePhotoUploadedAt)}`} alt={`รูปโปรไฟล์ ${employee.fullName}`} />
                  : <span aria-hidden="true">ไม่มีรูปโปรไฟล์</span>}
                {photoWriteEnabled && canWriteEmployees && <>
                  <label className="admin-employee-photo-consent"><input type="checkbox" checked={photoConsent[employee.id] ?? false} disabled={busy} onChange={(event) => { const checked = event.currentTarget.checked; setPhotoConsent((current) => ({ ...current, [employee.id]: checked })); }} />ยืนยันว่าได้รับอนุญาตและความยินยอมจากพนักงานแล้ว</label>
                  <label>รูปโปรไฟล์ส่วนตัว<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !photoConsent[employee.id] || employee.employmentStatus === "resigned" || employee.employmentStatus === "suspended"} onChange={(event) => { void uploadPhoto(employee, event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label>
                </>}
                <small>{synthetic ? "บันทึกรูปและประวัติไว้ในพื้นที่ส่วนตัว ไม่มีการลบอัตโนมัติ"
                  : photoWriteEnabled ? "รูปจริงจัดเก็บแบบส่วนตัว ต้องยืนยันความยินยอมก่อนอัปโหลด และไม่มีการลบอัตโนมัติ"
                    : "ประวัติรูปจริงเปิดให้อ่านตามสิทธิ์เท่านั้น การเขียนรูปถูกปิดจนกว่าจะเปิดใช้ใน protected staging"}</small>
              </div>}
              <div className="admin-form-grid">
                <label>ประเภท<select value={edit.classification} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, classification: event.target.value as EmployeeClassification } }))}>{prefixes.filter((prefix) => owner || ["S", "R", "C"].includes(prefix)).map((prefix) => <option key={prefix} value={prefix}>{prefix} · {classificationNames[prefix]}</option>)}</select></label>
                <label>ตำแหน่ง<input required maxLength={120} value={edit.position} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, position: event.target.value } }))} /></label>
                <label>ชื่อ-นามสกุล<input required maxLength={160} value={edit.fullName} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, fullName: event.target.value } }))} /></label>
                <label>ชื่อเล่น<input maxLength={80} value={edit.nickname ?? ""} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, nickname: event.target.value || null } }))} /></label>
                <label>อีเมล<input type="email" required maxLength={254} value={edit.email} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, email: event.target.value } }))} /></label>
                <label>โทรศัพท์<input type="tel" maxLength={40} value={edit.phone ?? ""} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, phone: event.target.value || null } }))} /></label>
                <label>วันเริ่มงาน<input type="date" value={edit.employmentStartedOn ?? ""} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, employmentStartedOn: event.target.value || null } }))} /></label>
                <label>สถานะการทำงาน<select value={edit.employmentStatus} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, employmentStatus: event.target.value as AdminEmployee["employmentStatus"] } }))}>{statuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}</select></label>
              </div>
              <label className="admin-employee-notes">บันทึกภายใน<textarea rows={3} maxLength={1000} value={edit.internalNotes ?? ""} onChange={(event) => setEdits((all) => ({ ...all, [employee.id]: { ...edit, internalNotes: event.target.value || null } }))} /></label>
              <div className="admin-form-actions"><button className="admin-secondary-button" disabled={busy} type="submit">บันทึกการเปลี่ยนแปลง</button>{synthetic !== null && <button className="admin-secondary-button" type="button" onClick={() => void showHistory(employee)}>ประวัติพนักงานและรูปภาพ</button>}</div>
              {synthetic === false && owner && employee.classification === "M" && employee.userId
                && !["resigned", "suspended"].includes(employee.employmentStatus)
                && edit.email.trim().toLowerCase() !== employee.email.trim().toLowerCase() && <div className="admin-form-actions">
                  <button className="admin-secondary-button" type="button" disabled={busy}
                    onClick={() => void requestManagerEmailChange(employee)}>ส่งรหัสยืนยันอีเมลใหม่</button>
                  <small>อีเมลที่ลงทะเบียนจะเปลี่ยนหลังจากยืนยันรหัสแบบใช้ครั้งเดียวเท่านั้น</small>
                </div>}
              {synthetic !== null && canWriteEmployees && employee.classification !== "O" && (owner || employee.classification !== "M") && employee.employmentStatus !== "resigned" && employee.employmentStatus !== "suspended" && employee.accessStatus !== "disabled" && <div className="admin-form-actions admin-employee-pin-actions">
                <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void openPinSetup(employee)}>{employee.pinSetupStatus === "active" ? "รีเซ็ต PIN" : employee.pinSetupStatus === "not_started" ? "เปิดการตั้งค่า PIN" : "เปิดการตั้งค่า PIN ใหม่"}</button>
                {synthetic && owner && employee.pinSetupStatus === "expired" && employee.userId === null && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void releaseExpiredId(employee)}>คืนรหัสที่หมดอายุ</button>}
                {employee.pinSetupExpiresAt && <small>หมดเวลาตั้งค่า {new Date(employee.pinSetupExpiresAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</small>}
              </div>}
              {synthetic !== null && histories[employee.id] && <ol className="admin-employee-history">{histories[employee.id].history.map((entry) => <li key={entry.displayId}><strong>{entry.displayId}</strong> · {classificationNames[entry.classification]} · {entry.retiredAt ? "สิ้นสุดแล้ว" : "ปัจจุบัน"}</li>)}</ol>}
              {synthetic !== null && histories[employee.id]?.profilePhotos.map((photo) => <div className="admin-employee-photo-history" key={photo.photoId}>
                <p>{photo.contentType} · {new Date(photo.uploadedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · {photo.dispositionStatus === "disposed" ? "ดำเนินการแล้ว" : photo.dispositionStatus === "disposing" ? "รอการดำเนินการด้วยตนเอง" : photo.replacedAt ? "ถูกแทนที่" : "ปัจจุบัน"}{photo.activeLegalHold && " · มี legal hold"}{photo.activeException && " · มีข้อยกเว้นการเก็บรักษา"}{photo.eligibilityAt && ` · ตรวจสอบได้ตั้งแต่ ${new Date(photo.eligibilityAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" })}`}{photo.eligible && " · รอการตรวจสอบและดำเนินการด้วยตนเองโดยเจ้าของ"}</p>
                {owner && histories[employee.id]?.photoDispositionEnabled && photo.eligible && photo.dispositionStatus !== "disposed" && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void disposePhoto(employee, photo)}>{photo.dispositionStatus === "disposing" ? "ลองดำเนินการรูปที่ค้างต่อ" : "ดำเนินการลบรูปที่เข้าเกณฑ์"}</button>}
              </div>)}
            </form>
          </details>;
        })}
        {!filtered.length && <p className="admin-empty-note">ไม่พบข้อมูลพนักงาน</p>}
      </div>}
    </section>
  </section>;
}

function toDraft(employee: AdminEmployee): EmployeeDraft {
  const { classification, fullName, nickname, email, phone, position, employmentStartedOn, internalNotes, employmentStatus } = employee;
  return { classification, fullName, nickname, email, phone, position, employmentStartedOn, internalNotes, employmentStatus };
}

function accessName(status: AdminEmployee["accessStatus"]) {
  return status === "not_provisioned" ? "ยังไม่สร้างบัญชี" : status;
}

function pinStatusName(status: AdminEmployee["pinSetupStatus"]) {
  return ({ not_started: "ยังไม่เปิด", pending: "รอตั้งค่า", expired: "หมดเวลา", active: "เปิดใช้งาน" })[status];
}
