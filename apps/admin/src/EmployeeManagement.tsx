import { useEffect, useMemo, useState } from "react";
import type { AdminEmployee, AdminSession, EmployeeClassification } from "../../../packages/contracts/src";
import { createAdminEmployee, getAdminEmployeeHistory, getAdminEmployees, updateAdminEmployee, uploadAdminEmployeePhoto } from "../../../src/client/employees-api";
import { releaseExpiredEmployeeId, startEmployeePinSetup, startProtectedEmployeePinSetup } from "../../../src/client/admin-api";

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
  const [setupCode, setSetupCode] = useState<{ employeeId: string; code: string; expiresAt: string } | null>(null);
  const [synthetic, setSynthetic] = useState<boolean | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const owner = session.user.role === "owner";
  const canWriteEmployees = session.capabilities.includes("*") || session.capabilities.includes("employees:write");

  async function reload() {
    const result = await getAdminEmployees();
    setEmployees(result.employees);
    setSynthetic(result.synthetic);
    setEdits(Object.fromEntries(result.employees.map((employee) => [employee.id, toDraft(employee)])));
  }

  useEffect(() => {
    let active = true;
    void getAdminEmployees().then((result) => {
      if (!active) return;
      setEmployees(result.employees);
      setSynthetic(result.synthetic);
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
    catch { setError("โหลดประวัติรหัสพนักงานไม่ได้"); }
  }

  async function openPinSetup(employee: AdminEmployee) {
    setBusy(true); setError(""); setNotice("");
    try {
      let issuedCode: { employeeId: string; setupCode: string; setupExpiresAt: string } | null = null;
      if (synthetic === false) {
        const result = await startProtectedEmployeePinSetup(employee.id, employee.revision, session.csrfToken);
        issuedCode = result;
      } else {
        await startEmployeePinSetup(employee.id, employee.revision, session.csrfToken);
      }
      await reload();
      setSetupCode(issuedCode ? { employeeId: issuedCode.employeeId, code: issuedCode.setupCode, expiresAt: issuedCode.setupExpiresAt } : null);
      setNotice(issuedCode ? "สร้างรหัสตั้งค่า PIN แล้ว ส่งต่อให้พนักงานด้วยวิธีส่วนตัว รหัสนี้แสดงครั้งเดียวและจะไม่ส่งทางอีเมล" : "เปิดช่วงเวลาตั้งค่า PIN แล้ว · session เดิมถูกยกเลิก");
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

  return <section className="admin-view admin-employee-management">
    <header className="admin-page-heading"><p className="admin-kicker">บุคลากร · {synthetic === null ? "กำลังตรวจสอบพื้นที่" : synthetic ? "local synthetic roster" : "protected staging roster"}</p><h1>พนักงาน</h1><p>{synthetic === false
      ? "จัดการทะเบียนพนักงานใน staging ที่ป้องกันด้วยบัญชีที่ยืนยันแล้ว ข้อมูลยังไม่เปิดสิทธิ์เข้าใช้งานร้านจริง"
      : "จัดการทะเบียนข้อมูลสังเคราะห์ในเครื่องพัฒนา"}</p></header>
    {synthetic !== null && <p className="admin-form-warning">{synthetic
      ? "พนักงานใหม่มีเวลาหนึ่งวันเพื่อตั้ง PIN ด้วยรหัสเริ่มต้น 000000 และยืนยัน PIN ส่วนตัวสองครั้ง การยกเลิกหรือเปลี่ยนสิทธิ์จะเพิกถอน session ทันที ไม่มีการส่งอีเมลจริง"
      : "ข้อมูลในทะเบียน staging แยกจากข้อมูลสังเคราะห์ รหัสตั้งค่า PIN จะสร้างเมื่อผู้มีสิทธิ์ร้องขอ แสดงครั้งเดียว และไม่ส่งทางอีเมล; ผู้จัดการต้องยืนยัน recovery email ก่อนลงชื่อเข้าใช้"}</p>}
    {setupCode && <aside className="admin-form-warning" role="status" aria-live="polite">
      <strong>รหัสตั้งค่า PIN สำหรับ {setupCode.employeeId}</strong>
      <code className="employee-pin-setup-code">{setupCode.code}</code>
      <p>หมดอายุ {new Date(setupCode.expiresAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}. แจ้งพนักงานโดยตรงและอย่าบันทึกรหัสไว้ในระบบอื่น</p>
      <button className="admin-secondary-button" type="button" onClick={() => setSetupCode(null)}>ซ่อนรหัสแล้ว</button>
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
                {canWriteEmployees && <>
                  <label className="admin-employee-photo-consent"><input type="checkbox" checked={photoConsent[employee.id] ?? false} disabled={busy} onChange={(event) => { const checked = event.currentTarget.checked; setPhotoConsent((current) => ({ ...current, [employee.id]: checked })); }} />ยืนยันว่าได้รับอนุญาตและความยินยอมจากพนักงานแล้ว</label>
                  <label>รูปโปรไฟล์ส่วนตัว<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !photoConsent[employee.id] || employee.employmentStatus === "resigned" || employee.employmentStatus === "suspended"} onChange={(event) => { void uploadPhoto(employee, event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label>
                </>}
                <small>บันทึกรูปและประวัติไว้ในพื้นที่ส่วนตัว รุ่นเดิมยังไม่ถูกลบจนกว่าจะมีนโยบายเก็บรักษาที่อนุมัติ</small>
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
              <div className="admin-form-actions"><button className="admin-secondary-button" disabled={busy} type="submit">บันทึกการเปลี่ยนแปลง</button>{synthetic && <button className="admin-secondary-button" type="button" onClick={() => void showHistory(employee)}>ประวัติรหัสพนักงาน</button>}</div>
              {synthetic !== null && canWriteEmployees && employee.classification !== "O" && (owner || employee.classification !== "M") && employee.employmentStatus !== "resigned" && employee.employmentStatus !== "suspended" && employee.accessStatus !== "disabled" && <div className="admin-form-actions admin-employee-pin-actions">
                <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void openPinSetup(employee)}>{employee.pinSetupStatus === "active" ? "รีเซ็ต PIN" : employee.pinSetupStatus === "not_started" ? "เปิดการตั้งค่า PIN" : "เปิดการตั้งค่า PIN ใหม่"}</button>
                {synthetic && owner && employee.pinSetupStatus === "expired" && employee.userId === null && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void releaseExpiredId(employee)}>คืนรหัสที่หมดอายุ</button>}
                {employee.pinSetupExpiresAt && <small>หมดเวลาตั้งค่า {new Date(employee.pinSetupExpiresAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</small>}
              </div>}
              {synthetic && histories[employee.id] && <ol className="admin-employee-history">{histories[employee.id].history.map((entry) => <li key={entry.displayId}><strong>{entry.displayId}</strong> · {classificationNames[entry.classification]} · {entry.retiredAt ? "สิ้นสุดแล้ว" : "ปัจจุบัน"}</li>)}</ol>}
              {synthetic && histories[employee.id]?.profilePhotos.map((photo) => <p className="admin-employee-photo-history" key={photo.uploadedAt}>{photo.contentType} · {new Date(photo.uploadedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · {photo.dispositionStatus === "disposed" ? "ลบตามกำหนดแล้ว" : photo.dispositionStatus === "disposing" ? "รอลบจาก private storage" : photo.replacedAt ? "ถูกแทนที่" : "ปัจจุบัน"}</p>)}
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
