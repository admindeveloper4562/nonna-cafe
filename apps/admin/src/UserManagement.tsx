import { useEffect, useState } from "react";
import type { AdminRole, AdminSession, AdminUser } from "../../../packages/contracts/src";
import { getAdminUsers, revokeDevelopmentSessions, updateDevelopmentUser } from "../../../src/client/users-api";

const roles: Record<AdminRole, string> = { owner: "เจ้าของ", manager: "ผู้จัดการ", marketing: "การตลาด", staff: "พนักงาน" };
const states = { invited: "เชิญแล้ว", active: "เปิดใช้งาน", disabled: "ปิดใช้งาน" } as const;

export function UserManagement({ session }: { session: AdminSession }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [edits, setEdits] = useState<Record<string, { role: AdminRole; status: AdminUser["status"] }>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function reload() {
    setLoading(true); setError("");
    try {
      const result = await getAdminUsers();
      setUsers(result.users);
      setEdits(Object.fromEntries(result.users.map((user) => [user.id, { role: user.role, status: user.status }])));
    } catch { setError("โหลดบัญชีสังเคราะห์ไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }
  useEffect(() => { let active = true; void getAdminUsers().then((result) => {
    if (active) { setUsers(result.users); setEdits(Object.fromEntries(result.users.map((user) => [user.id, { role: user.role, status: user.status }]))); setLoading(false); }
  }).catch(() => { if (active) { setError("โหลดบัญชีสังเคราะห์ไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); setLoading(false); } });
  return () => { active = false; }; }, []);

  async function save(user: AdminUser) {
    const edit = edits[user.id];
    if (!edit) return;
    setBusyId(user.id); setError(""); setNotice("");
    try {
      await updateDevelopmentUser(user.id, user.revision, edit.role, edit.status, session.csrfToken);
      setNotice(`บันทึกสิทธิ์ของ ${user.displayName} แล้ว`); await reload();
    } catch { setError("บัญชีเปลี่ยนหรือไม่มี active owner สำรอง โหลดรายการล่าสุดก่อนลองอีกครั้ง"); }
    finally { setBusyId(""); }
  }
  async function revoke(user: AdminUser) {
    if (!window.confirm(`เพิกถอนทุก session ของ ${user.displayName} หรือไม่?`)) return;
    setBusyId(user.id); setError(""); setNotice("");
    try {
      const result = await revokeDevelopmentSessions(user.id, session.csrfToken) as { revokedSessions?: number };
      setNotice(`เพิกถอน ${result.revokedSessions ?? 0} session แล้ว`); await reload();
    } catch { setError("เพิกถอน session ไม่ได้ ตรวจสอบสิทธิ์แล้วลองอีกครั้ง"); }
    finally { setBusyId(""); }
  }

  return <section className="admin-view admin-user-management">
    <header className="admin-page-heading"><p className="admin-kicker">บัญชีและสิทธิ์ · local only</p><h1>ผู้ใช้และสิทธิ์</h1><p>จัดการได้เฉพาะบัญชีสังเคราะห์ในฐานข้อมูลพัฒนา ยังไม่มีการเชื่อมผู้ให้บริการตัวตนจริงหรือ MFA สำหรับ production</p></header>
    <p className="admin-form-warning">หน้านี้ไม่สร้างบัญชีจริง ไม่ตั้งรหัสผ่าน และไม่เปลี่ยนบัญชีที่มาจาก identity provider ภายนอก</p>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดบัญชี…</p> : <div className="admin-user-list">
      {users.map((user) => {
        const edit = edits[user.id] ?? { role: user.role, status: user.status };
        return <article key={user.id}>
          <div className="admin-user-identity"><strong>{user.displayName}</strong><span>{user.email}</span><small>revision {user.revision} · active sessions {user.activeSessions}</small></div>
          <label>บทบาท<select aria-label={`บทบาท ${user.displayName}`} value={edit.role} onChange={(event) => setEdits((previous) => ({ ...previous, [user.id]: { ...edit, role: event.target.value as AdminRole } }))}>{Object.entries(roles).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></label>
          <label>สถานะ<select aria-label={`สถานะ ${user.displayName}`} value={edit.status} onChange={(event) => setEdits((previous) => ({ ...previous, [user.id]: { ...edit, status: event.target.value as AdminUser["status"] } }))}>{Object.entries(states).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>
          <div className="admin-form-actions"><button className="admin-secondary-button" type="button" disabled={busyId === user.id || (edit.role === user.role && edit.status === user.status)} onClick={() => void save(user)}>บันทึกสิทธิ์</button><button className="admin-secondary-button" type="button" disabled={busyId === user.id || user.activeSessions === 0} onClick={() => void revoke(user)}>เพิกถอน sessions</button></div>
        </article>;
      })}
      {!users.length && <p className="admin-empty-note">ไม่มีบัญชีพัฒนาในฐานข้อมูลนี้</p>}
    </div>}
  </section>;
}
