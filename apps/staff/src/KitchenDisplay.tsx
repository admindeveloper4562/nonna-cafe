import { useCallback, useEffect, useState } from "react";
import { ApiErrorSchema, KitchenQueueSchema, KitchenTransitionResultSchema, PreparationStationsSettingsSchema, type AdminSession, type KitchenQueueItem, type PreparationStationsSettings } from "../../../packages/contracts/src";

type Action = "accept" | "start" | "ready" | "reject" | "delivered";

export function KitchenDisplay({ session, station = "food" }: { session: AdminSession; station?: "food" | "beverage" }) {
  const queuePath = station === "food" ? "kitchen" : "beverages";
  const isBeverage = station === "beverage";
  const [items, setItems] = useState<KitchenQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [rejectingId, setRejectingId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stationSettings, setStationSettings] = useState<PreparationStationsSettings | null>(null);
  const stationLabel = stationSettings?.stations.find((entry) => entry.key === station)?.displayNameTh
    ?? (isBeverage ? "คิวเตรียมเครื่องดื่ม" : "คิวครัวอาหาร");

  const reload = useCallback(async () => {
    try {
      const response = await fetch(`/api/v1/staff/${queuePath}/orders`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Kitchen queue unavailable.");
      setItems(KitchenQueueSchema.parse(body).items); setError("");
      const configuredStations = await loadPreparationStationSettings();
      if (configuredStations) setStationSettings(configuredStations);
    } catch { setError("โหลดคิวครัวไม่ได้ · ตรวจสอบสิทธิ์และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }, [queuePath]);

  useEffect(() => {
    let active = true;
    void loadPreparationStationSettings().then((configuredStations) => {
      if (active && configuredStations) setStationSettings(configuredStations);
    });
    void fetch(`/api/v1/staff/${queuePath}/orders`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Kitchen queue unavailable.");
        if (active) { setItems(KitchenQueueSchema.parse(body).items); setError(""); }
      }).catch(() => { if (active) setError("โหลดคิวครัวไม่ได้ · ตรวจสอบสิทธิ์และลองอีกครั้ง"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [queuePath]);

  async function transition(item: KitchenQueueItem, action: Action) {
    if (action === "reject" && !reason.trim()) { setError("ระบุเหตุผลก่อนปฏิเสธรายการ"); return; }
    setBusyId(item.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/v1/staff/${queuePath}/items/${encodeURIComponent(item.id)}/transition`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken },
        body: JSON.stringify({ expectedRevision: item.revision, action, ...(action === "reject" ? { reason: reason.trim() } : {}) }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Kitchen update failed.");
      KitchenTransitionResultSchema.parse(body);
      setNotice("บันทึกสถานะครัวแล้ว"); setRejectingId(""); setReason(""); await reload();
    } catch (cause) { await reload(); setError(cause instanceof Error ? cause.message : "บันทึกไม่ได้ · โหลดคิวล่าสุดก่อนลองอีกครั้ง"); }
    finally { setBusyId(""); }
  }

  return <section className="staff-kitchen" aria-labelledby="preparation-title">
    <div className="staff-heading"><div><p className="staff-eyebrow">PREPARATION · LOCAL SYNTHETIC</p><h1 id="preparation-title">{stationLabel}</h1></div><button className="staff-button staff-button--quiet" type="button" onClick={() => { setLoading(true); void reload(); }}>โหลดคิวใหม่</button></div>
    <p className="staff-kitchen__note">ข้อมูลสังเคราะห์สำหรับทดสอบ · ระบบไม่แสดงการเตรียมอาหารหรือส่งออเดอร์ให้ร้านจริง</p>
    {error && <p className="staff-error" role="alert">{error}</p>}{notice && <p className="staff-notice" role="status">{notice}</p>}
    {loading ? <p className="staff-empty" role="status">กำลังโหลดคิว…</p> : items.length ? <div className="staff-kitchen__grid">
      {items.map((item) => <article className="staff-kitchen__card" key={item.id}>
        <header><div><p className="staff-eyebrow">{item.tableDisplay} · {item.zoneNames}</p><h2>{item.itemName}</h2></div><span className={`staff-kitchen__status staff-kitchen__status--${item.status}`}>{kitchenStatus(item.status)}</span></header>
        <p className="staff-kitchen__quantity">× {item.quantity}{item.takeaway ? " · นำกลับ" : ""}</p>
        {item.specialInstructions && <p className="staff-kitchen__instructions"><b>คำขอเพิ่มเติม</b><br />{item.specialInstructions}</p>}
        <p className="staff-kitchen__time">รับรายการ {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(item.createdAt))}{item.preparationStartedAt ? ` · เริ่ม ${new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(item.preparationStartedAt))}` : ""}</p>
        {rejectingId === item.id && <label className="staff-kitchen__reason"><span>เหตุผลที่ปฏิเสธ</span><textarea rows={2} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
        <div className="staff-kitchen__actions">
          {item.status === "submitted" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "accept")}>รับรายการ</button>}
          {item.status === "accepted" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "start")}>เริ่มเตรียม</button>}
          {item.status === "preparing" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "ready")}>{isBeverage ? "เครื่องดื่มพร้อม" : "อาหารพร้อม"}</button>}
          {isBeverage && item.status === "ready" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "delivered")}>ส่งมอบเครื่องดื่ม</button>}
          {(item.status === "submitted" || item.status === "accepted") && (rejectingId === item.id
            ? <button className="staff-button staff-button--danger" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "reject")}>ยืนยันปฏิเสธ</button>
            : <button className="staff-button staff-button--quiet" disabled={busyId === item.id} type="button" onClick={() => { setError(""); setRejectingId(item.id); setReason(""); }}>ปฏิเสธรายการ</button>)}
        </div>
      </article>)}
    </div> : <div className="staff-empty"><h2>ไม่มีรายการในคิวครัว</h2><p>รายการอาหารที่สั่งจากโต๊ะปัจจุบันจะแสดงที่นี่</p></div>}
  </section>;
}

async function loadPreparationStationSettings() {
  try {
    const response = await fetch("/api/v1/staff/preparation-stations", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    return PreparationStationsSettingsSchema.parse(await response.json());
  } catch { return null; }
}

function kitchenStatus(status: KitchenQueueItem["status"]) {
  return ({ submitted: "รับคำสั่งใหม่", accepted: "รับเข้าคิวแล้ว", preparing: "กำลังเตรียม", ready: "พร้อมส่ง" })[status];
}
