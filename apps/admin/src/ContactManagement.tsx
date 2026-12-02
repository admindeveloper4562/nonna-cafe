import { useCallback, useEffect, useState } from "react";
import type { AdminContactItem, AdminSession, ContactStatus } from "../../../packages/contracts/src";
import { anonymizeSyntheticContact, getAdminContacts, updateContactLegalHold, updateContactStatus } from "../../../src/client/contact-api";

const filters = ["active", "new", "in_progress", "resolved", "spam", "disposed", "all"] as const;
const statusNames: Record<ContactStatus, string> = {
  new: "ใหม่", in_progress: "กำลังดำเนินการ", resolved: "ปิดแล้ว", spam: "สแปม", disposed: "ลบข้อมูลแล้ว",
};

export function ContactManagement({ session }: { session: AdminSession }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("active");
  const [items, setItems] = useState<AdminContactItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const owner = session.user.role === "owner";

  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const page = await getAdminContacts(filter, offset);
      setItems(page.items); setTotal(page.total); setNow(Date.now());
    }
    catch { setError("โหลดกล่องข้อความไม่ได้ กรุณาลองอีกครั้ง"); }
    finally { setLoading(false); }
  }, [filter, offset]);

  useEffect(() => {
    let active = true;
    void getAdminContacts(filter, offset).then((data) => {
      if (active) { setItems(data.items); setTotal(data.total); setNow(Date.now()); setError(""); }
    }).catch(() => {
      if (active) setError("โหลดกล่องข้อความไม่ได้ กรุณาลองอีกครั้ง");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter, offset]);

  async function run(id: string, action: () => Promise<unknown>, message: string) {
    setBusy(id); setError(""); setNotice("");
    try { await action(); await reload(); setNotice(message); }
    catch { setError("รายการเปลี่ยนไปหรือบันทึกไม่ได้ กรุณาโหลดใหม่แล้วตรวจข้อมูลอีกครั้ง"); }
    finally { setBusy(null); }
  }

  function changeStatus(item: AdminContactItem, status: Exclude<ContactStatus, "disposed">) {
    void run(item.id, () => updateContactStatus(item.id, item.revision, status, session.csrfToken), "อัปเดตสถานะข้อความแล้ว");
  }

  return <section className="admin-view admin-contact-management" aria-labelledby="contact-inbox-heading">
    <header className="admin-page-heading">
      <p className="admin-kicker">ข้อความจากเว็บไซต์ · สำหรับเจ้าของและผู้จัดการ</p>
      <h2 id="contact-inbox-heading">กล่องข้อความติดต่อ</h2>
      <p>ข้อมูลติดต่อจะแสดงเฉพาะบัญชีที่ได้รับสิทธิ์ บันทึกสถานะมีประวัติการตรวจสอบ และไม่มีการส่งข้อความเหล่านี้ไปยังอีเมล</p>
    </header>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    <div className="admin-contact-toolbar">
      <label><span>สถานะ</span><select value={filter} onChange={(event) => { setFilter(event.target.value as typeof filter); setOffset(0); }}>
        {filters.map((status) => <option key={status} value={status}>{status === "active" ? "ใหม่และกำลังดำเนินการ" : status === "all" ? "ทั้งหมด" : statusNames[status]}</option>)}
      </select></label>
      <button type="button" className="admin-secondary-button" onClick={() => void reload()} disabled={loading}>โหลดใหม่</button>
    </div>
    {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดข้อความ…</p> : <div className="admin-contact-list">
      {items.map((item) => {
        const eligible = item.synthetic && item.status === "resolved" && !item.legalHold
          && now !== null && item.retentionEligibleAt !== null && Date.parse(item.retentionEligibleAt) <= now;
        return <article className="admin-contact-card" key={item.id}>
          <header><div><strong>{item.reference}</strong><span className={`admin-state admin-state--${item.status}`}>{statusNames[item.status]}</span>
            {item.synthetic && <span className="admin-synthetic-tag">สังเคราะห์</span>}</div><time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time></header>
          {item.status === "disposed" ? <p className="admin-contact-redacted">เก็บไว้เฉพาะข้อมูลอ้างอิงแล้ว รายละเอียดติดต่อถูกลบตามการจัดเก็บข้อมูล</p> : <>
            <dl><div><dt>ชื่อ</dt><dd>{item.name}</dd></div><div><dt>อีเมล</dt><dd>{item.email}</dd></div>
              <div><dt>หัวข้อ</dt><dd>{topicName(item.topic)}</dd></div><div><dt>ภาษาและ notice</dt><dd>{item.locale} · revision {item.privacyRevision}</dd></div></dl>
            <p className="admin-contact-message">{item.message}</p>
          </>}
          {item.status === "resolved" && <p className="admin-contact-retention">ครบกำหนดพิจารณาจัดการข้อมูล: {item.retentionEligibleAt ? formatDate(item.retentionEligibleAt) : "ไม่พร้อม"} · {item.legalHold ? "มี legal hold" : "ไม่มี legal hold"}</p>}
          {item.status !== "disposed" && <div className="admin-form-actions">
            {item.status === "new" && <button type="button" disabled={busy === item.id} onClick={() => changeStatus(item, "in_progress")}>เริ่มดำเนินการ</button>}
            {item.status === "in_progress" && <button type="button" disabled={busy === item.id} onClick={() => changeStatus(item, "resolved")}>ปิดรายการ</button>}
            {item.status === "resolved" && <button type="button" disabled={busy === item.id} onClick={() => changeStatus(item, "in_progress")}>เปิดรายการอีกครั้ง</button>}
            {item.status !== "spam" && <button type="button" disabled={busy === item.id} onClick={() => changeStatus(item, "spam")}>ทำเครื่องหมายสแปม</button>}
            {item.status === "spam" && <button type="button" disabled={busy === item.id} onClick={() => changeStatus(item, "new")}>คืนสู่กล่องข้อความ</button>}
            {owner && <button type="button" disabled={busy === item.id} onClick={() => void run(item.id,
              () => updateContactLegalHold(item.id, item.revision, !item.legalHold, session.csrfToken),
              item.legalHold ? "ยกเลิก legal hold แล้ว" : "ตั้ง legal hold แล้ว")}>{item.legalHold ? "ยกเลิก legal hold" : "ตั้ง legal hold"}</button>}
            {owner && eligible && <button type="button" disabled={busy === item.id} onClick={() => {
              if (window.confirm("ลบชื่อ อีเมล และข้อความของรายการสังเคราะห์นี้หรือไม่? การดำเนินการนี้ย้อนกลับไม่ได้")) {
                void run(item.id, () => anonymizeSyntheticContact(item.id, item.revision, session.csrfToken), "ลบข้อมูลส่วนบุคคลของรายการสังเคราะห์แล้ว");
              }
            }}>ลบข้อมูลสังเคราะห์ที่ครบกำหนด</button>}
          </div>}
        </article>;
      })}
      {!items.length && <p className="admin-empty-note">ไม่มีข้อความในสถานะนี้</p>}
    </div>}
    {!loading && <nav className="admin-contact-pagination" aria-label="หน้าในกล่องข้อความ">
      <span>{total === 0 ? "ไม่มีรายการ" : `${offset + 1}–${Math.min(offset + 100, total)} จาก ${total} รายการ`}</span>
      <button type="button" className="admin-secondary-button" disabled={loading || offset === 0}
        onClick={() => setOffset(Math.max(0, offset - 100))}>ก่อนหน้า</button>
      <button type="button" className="admin-secondary-button" disabled={loading || offset + 100 >= total}
        onClick={() => setOffset(offset + 100)}>ถัดไป</button>
    </nav>}
  </section>;
}

function formatDate(value: string) { return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date(value)); }
function topicName(topic: AdminContactItem["topic"]) { return ({ general: "ทั่วไป", reservation: "การจอง", event: "กิจกรรมส่วนตัว", media: "สื่อ", privacy: "ความเป็นส่วนตัว", other: "อื่น ๆ" })[topic]; }
