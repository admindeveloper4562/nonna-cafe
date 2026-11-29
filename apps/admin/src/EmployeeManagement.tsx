import { useEffect, useMemo, useState } from "react";
import type { AdminEmployee, AdminSession, EmployeeClassification } from "../../../packages/contracts/src";
import { createAdminEmployee, getAdminEmployeeHistory, getAdminEmployees, updateAdminEmployee } from "../../../src/client/employees-api";

type EmployeeDraft = Omit<AdminEmployee, "id" | "employeeId" | "userId" | "supervisorUserId" | "accessStatus" | "revision">;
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
  const [histories, setHistories] = useState<Record<string, EmployeeHistory["history"]>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const owner = session.user.role === "owner";

  async function reload() {
    const result = await getAdminEmployees();
    setEmployees(result.employees);
    setEdits(Object.fromEntries(result.employees.map((employee) => [employee.id, toDraft(employee)])));
  }

  useEffect(() => {
    let active = true;
    void getAdminEmployees().then((result) => {
      if (!active) return;
      setEmployees(result.employees);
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
      await reload(); setDraft(blankDraft); setNotice(`เพิ่มข้อมูลพนักงาน ${result.employeeId} แล้ว · ยังไม่ได้สร้างบัญชีเข้าสู่ระบบ`);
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

  async function showHistory(employee: AdminEmployee) {
    setError("");
    try {
      const result = await getAdminEmployeeHistory(employee.id);
      setHistories((current) => ({ ...current, [employee.id]: result.history }));
    }
    catch { setError("โหลดประวัติรหัสพนักงานไม่ได้"); }
  }

  return <section className="admin-view admin-employee-management">
    <header className="admin-page-heading"><p className="admin-kicker">บุคลากร · local synthetic roster</p><h1>พนักงาน</h1><p>จัดการข้อมูลพนักงานและประวัติรหัสแยกตามประเภท ข้อมูลนี้ยังไม่เปิดการเข้าสู่ระบบหรือ enrollment</p></header>
    <p className="admin-form-warning">รหัสใหม่จะเพิ่มเลขตามประเภทและไม่ถูกนำกลับมาใช้ บัญชีเข้าสู่ระบบ การตั้ง PIN และรูปถ่ายจะเปิดในงานแยกหลังผ่านการตรวจความปลอดภัย</p>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    <form className="admin-panel admin-employee-form" onSubmit={(event) => void create(event)}>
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
    </form>

    <section className="admin-panel" aria-labelledby="employee-list-heading">
      <div className="admin-section-title"><h2 id="employee-list-heading">ทะเบียนพนักงาน</h2><label>ค้นหา<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="รหัส ชื่อ อีเมล หรือตำแหน่ง" /></label></div>
      {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดทะเบียน…</p> : <div className="admin-employee-list">
        {filtered.map((employee) => {
          const edit = edits[employee.id] ?? toDraft(employee);
          return <details className="admin-employee-card" key={employee.id}>
            <summary><span><strong>{employee.employeeId} · {employee.fullName}</strong><small>{classificationNames[employee.classification]} · {statusNames[employee.employmentStatus]} · บัญชี {accessName(employee.accessStatus)}</small></span></summary>
            <form className="admin-employee-edit" onSubmit={(event) => { event.preventDefault(); void save(employee); }}>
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
              <div className="admin-form-actions"><button className="admin-secondary-button" disabled={busy} type="submit">บันทึกการเปลี่ยนแปลง</button><button className="admin-secondary-button" type="button" onClick={() => void showHistory(employee)}>ประวัติรหัสพนักงาน</button></div>
              {histories[employee.id] && <ol className="admin-employee-history">{histories[employee.id].map((entry) => <li key={entry.displayId}><strong>{entry.displayId}</strong> · {classificationNames[entry.classification]} · {entry.retiredAt ? "สิ้นสุดแล้ว" : "ปัจจุบัน"}</li>)}</ol>}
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
