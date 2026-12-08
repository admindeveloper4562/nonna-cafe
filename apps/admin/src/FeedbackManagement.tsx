import { useEffect, useState } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import { exportFeedback, getFeedback, getFeedbackSummary, moderateFeedback, type AdminFeedbackList, type AdminFeedbackSummary } from "../../../src/client/operations-api";

export function FeedbackManagement({ session, localDevelopment }: { session: AdminSession; localDevelopment: boolean }) {
  const [summary, setSummary] = useState<AdminFeedbackSummary | null>(null);
  const [list, setList] = useState<AdminFeedbackList | null>(null);
  const [state, setState] = useState("pending");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canAggregate = has(session, "feedback:aggregate");
  const canRead = has(session, "feedback:read");
  const canModerate = has(session, "feedback:moderate");
  const canExport = has(session, "feedback:export");

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const range = { from: from || undefined, to: to || undefined };
      setSummary(canAggregate ? await getFeedbackSummary(range) : null);
      setList(canRead ? await getFeedback({ ...range, state }) : null);
    } catch { setError("โหลดความคิดเห็นไม่ได้ กรุณาตรวจสิทธิ์ วันที่ และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }

  useEffect(() => { let active = true; void Promise.all([
    canAggregate ? getFeedbackSummary({ from: from || undefined, to: to || undefined }) : Promise.resolve(null),
    canRead ? getFeedback({ from: from || undefined, to: to || undefined, state }) : Promise.resolve(null),
  ]).then(([result, entries]) => { if (active) { setSummary(result); setList(entries); setError(""); setLoading(false); } })
    .catch(() => { if (active) { setError("โหลดความคิดเห็นไม่ได้ กรุณาตรวจสิทธิ์ วันที่ และลองอีกครั้ง"); setLoading(false); } });
    return () => { active = false; };
  }, [canAggregate, canRead, from, state, to]);

  async function setModeration(id: string, revision: number, nextState: "reviewed" | "spam" | "archived") {
    setBusyId(id); setError(""); setNotice("");
    try {
      await moderateFeedback(id, revision, nextState, session.csrfToken);
      setNotice("บันทึกสถานะการตรวจทานแล้ว");
      await reload();
    } catch { setError("รายการเปลี่ยนหรือไม่มีสิทธิ์ โหลดสถานะล่าสุดก่อนลองอีกครั้ง"); }
    finally { setBusyId(""); }
  }

  async function download() {
    setError("");
    try {
      const blob = await exportFeedback({ from: from || undefined, to: to || undefined });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = "nonna-feedback.csv"; link.click(); URL.revokeObjectURL(url);
    } catch { setError("ส่งออกรายงานไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
  }

  return <section className="admin-view admin-feedback">
    <header className="admin-page-heading"><p className="admin-kicker">{localDevelopment ? "ข้อมูลในเครื่อง · สังเคราะห์" : "ข้อมูลแยกตามขอบเขตจริง · จำกัดสิทธิ์"}</p><h1>ความคิดเห็นจากผู้มาเยือน</h1><p>ความคิดเห็นส่วนตัวสำหรับทีมงานเท่านั้น ไม่มีการเผยแพร่ข้อความความคิดเห็นบนเว็บไซต์</p></header>
    <div className="admin-feedback-filters">
      <label>ตั้งแต่<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>ถึง<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      {canRead && <label>สถานะ<select value={state} onChange={(event) => setState(event.target.value)}><option value="pending">รอตรวจทาน</option><option value="reviewed">ตรวจทานแล้ว</option><option value="spam">สแปม</option><option value="archived">เก็บแล้ว</option><option value="all">ทั้งหมด</option></select></label>}
      <button type="button" className="admin-secondary-button" onClick={() => void reload()} disabled={loading}>โหลดใหม่</button>
      {canExport && <button type="button" className="admin-secondary-button" onClick={() => void download()}>ส่งออก CSV</button>}
    </div>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading && <p className="admin-inline-loading" role="status">กำลังอ่านข้อมูลจากฐานข้อมูล…</p>}
    {summary && <>
      <div className="admin-feedback-summary">
        <article><span>{localDevelopment ? "จำนวนความคิดเห็น" : "ความคิดเห็นที่ตรวจทานแล้ว"}</span><strong>{summary.total}</strong><small>{summary.synthetic} รายการเป็นข้อมูลสังเคราะห์</small></article>
        <article><span>ประสบการณ์โดยรวม</span><strong>{summary.averageOverall ?? "—"}<small>/ 5</small></strong><RatingDistribution distribution={summary.byRating} /></article>
        <article><span>อาหารและเครื่องดื่ม</span><strong>{summary.averageFood ?? "—"}<small>/ 5</small></strong></article>
        <article><span>บริการ · บรรยากาศ</span><strong>{summary.averageService ?? "—"} · {summary.averageAtmosphere ?? "—"}<small> / 5</small></strong></article>
      </div>
    </>}
    {!canRead && <p className="admin-form-warning">บัญชีนี้เห็นเฉพาะสรุปรวม ไม่มีข้อความหรือข้อมูลรายบุคคล</p>}
    {canRead && <div className="admin-feedback-list">
        <div className="admin-menu-list__head"><span>อ้างอิง · คะแนน</span><span>การตรวจทาน</span></div>
        {list?.entries.map((entry) => <article className="admin-feedback-entry" key={entry.id}>
          <div className="admin-feedback-entry__head"><div><strong>{entry.reference}</strong><small>{new Date(entry.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · {entry.locale}</small></div><span className={`admin-state admin-state--${entry.moderationState}`}>{moderationLabel(entry.moderationState)}</span></div>
          <p className="admin-feedback-entry__ratings">รวม {entry.overallRating}/5 · อาหาร {entry.foodRating ?? "—"} · บริการ {entry.serviceRating ?? "—"} · บรรยากาศ {entry.atmosphereRating ?? "—"}</p>
          <p className="admin-feedback-entry__comment">{entry.comment || "ไม่มีข้อความเพิ่มเติม"}</p>
          {entry.synthetic && <span className="admin-synthetic-tag">ข้อมูลสังเคราะห์</span>}
          {canModerate && <div className="admin-form-actions">
            {entry.moderationState === "pending" && <button type="button" className="admin-secondary-button" disabled={busyId === entry.id} onClick={() => void setModeration(entry.id, entry.revision, "reviewed")}>ทำเครื่องหมายตรวจแล้ว</button>}
            {entry.moderationState !== "archived" && <button type="button" className="admin-secondary-button" disabled={busyId === entry.id} onClick={() => void setModeration(entry.id, entry.revision, "archived")}>เก็บเข้าคลัง</button>}
            {entry.moderationState !== "spam" && entry.moderationState !== "archived" && <button type="button" className="admin-secondary-button" disabled={busyId === entry.id} onClick={() => void setModeration(entry.id, entry.revision, "spam")}>ทำเครื่องหมายสแปม</button>}
          </div>}
        </article>)}
        {!list?.entries.length && <p className="admin-empty-note">ไม่มีความคิดเห็นตามตัวกรองนี้</p>}
        {list && list.total > list.entries.length && <p className="admin-empty-note">แสดง {list.entries.length} จาก {list.total} รายการล่าสุด</p>}
      </div>}
  </section>;
}

function RatingDistribution({ distribution }: { distribution: AdminFeedbackSummary["byRating"] }) {
  const label = distribution.map(({ rating, count }) => `${rating} ดาว ${count} รายการ`).join(", ");
  return <div className="admin-feedback-bars" role="img" aria-label={`การกระจายคะแนนโดยรวม: ${label}`}>{distribution.map(({ rating, count }) => {
    const height = Math.max(count ? 12 : 2, count * 8);
    return <span key={rating} aria-hidden="true"><svg width="10" height={height} viewBox={`0 0 10 ${height}`}><rect width="10" height={height} fill="currentColor" /></svg><small>{rating}</small></span>;
  })}</div>;
}

function has(session: AdminSession, capability: string) { return session.capabilities.includes("*") || session.capabilities.includes(capability); }
function moderationLabel(state: string) { return ({ pending: "รอตรวจ", reviewed: "ตรวจแล้ว", spam: "สแปม", archived: "เก็บแล้ว" })[state] ?? state; }
