import { useEffect, useState } from "react";
import { getAdminSystemHealth, type AdminSystemHealth } from "../../../src/client/operations-api";

export function SystemHealth() {
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    setError("");
    try { setHealth(await getAdminSystemHealth()); }
    catch { setError("ไม่สามารถอ่านข้อมูลสุขภาพระบบได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    void getAdminSystemHealth().then((result) => { if (active) setHealth(result); })
      .catch(() => { if (active) setError("ไม่สามารถอ่านข้อมูลสุขภาพระบบได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <section className="admin-view">
    <header className="admin-page-heading"><p className="admin-kicker">ข้อมูลจากระบบในเครื่องและ Worker</p><h1>System Health</h1><p>แสดงสถานะที่อ่านได้จริงจาก Worker, D1, R2 และ notification outbox ส่วนที่ยังไม่มี provider จะระบุไว้ตามจริง</p></header>
    <button className="admin-secondary-button" type="button" onClick={() => void refresh()} disabled={loading}>ตรวจสอบอีกครั้ง</button>
    {loading && <p className="admin-inline-loading" role="status">กำลังตรวจสอบระบบ…</p>}
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {health && <>
      <div className="admin-health-grid">
        <HealthCard label="แอปพลิเคชัน" value={`v${health.applicationVersion}`} detail={`${health.environment} · ตรวจเมื่อ ${new Date(health.checkedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}`} />
        <HealthCard label="D1 migrations" value={`${health.database.appliedMigrations} applied`} detail={`ล่าสุด ${health.database.latestMigration ?? "ยังไม่มีข้อมูล"}`} />
        <HealthCard label="R2 media binding" value={health.mediaBinding === "bound" ? "เชื่อม binding แล้ว" : "ยังไม่กำหนด"} detail="สถานะ binding ไม่ยืนยันความพร้อมของ provider ภายนอก" />
        <HealthCard label="Notification outbox" value={`${health.notifications.pending} pending · ${health.notifications.retry} retry · ${health.notifications.failed} failed`} detail="จำนวนรายการเท่านั้น; ไม่แสดงข้อมูลติดต่อ" />
      </div>
      <section className="admin-panel admin-health-panel" aria-labelledby="health-flags"><h2 id="health-flags">Feature flags</h2><ul>{Object.entries(health.features).map(([name, enabled]) => <li key={name}><span>{featureName[name] ?? name}</span><strong>{enabled ? "เปิด" : "ปิด"}</strong></li>)}</ul></section>
      <section className="admin-panel admin-health-panel" aria-labelledby="health-gates"><h2 id="health-gates">การตรวจสอบภายนอก</h2><ul><li><span>External monitoring</span><strong>ยังไม่ได้กำหนด</strong></li><li><span>Provider backups</span><strong>ยังไม่ได้กำหนด</strong></li></ul><p>การกู้คืน D1/R2 ในเครื่องมีหลักฐานแยกต่างหาก และยังใช้ยืนยันการกู้คืนจาก provider หรือ production ไม่ได้</p></section>
    </>}
  </section>;
}

function HealthCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="admin-panel"><p>{label}</p><strong>{value}</strong><small>{detail}</small></article>;
}

const featureName: Record<string, string> = { developmentAuth: "Development authentication", reservations: "Reservation intake", analytics: "Analytics collection", mediaPublishing: "Media publication" };
