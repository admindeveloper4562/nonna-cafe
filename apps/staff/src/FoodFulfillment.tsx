import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiErrorSchema, FulfillmentActionInputSchema, FulfillmentActionResultSchema, FulfillmentQueueSchema,
  ProtectedActualFulfillmentQueueSchema,
  type AdminSession, type FulfillmentActionInput, type FulfillmentQueueItem,
} from "../../../packages/contracts/src";

type Action = FulfillmentActionInput["action"];

export function FoodFulfillment({ session, scope = "synthetic" }: { session: AdminSession; scope?: "synthetic" | "protected_actual" }) {
  const [items, setItems] = useState<FulfillmentQueueItem[]>([]);
  const [quantity, setQuantity] = useState<Record<string, number>>({});
  const [issueCode, setIssueCode] = useState<Record<string, "incorrect_item" | "damaged_item" | "other">>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [readyAnnouncement, setReadyAnnouncement] = useState("");
  const previousItemIds = useRef<Set<string> | null>(null);
  const reloadSequence = useRef(0);

  const reload = useCallback(async () => {
    const sequence = ++reloadSequence.current;
    try {
      const root = scope === "protected_actual" ? "/api/v1/staff/protected/actual/fulfillment" : "/api/v1/staff/fulfillment";
      const response = await fetch(`${root}/orders`, { credentials: "same-origin", cache: "no-store" });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Fulfillment queue unavailable.");
      const nextItems = (scope === "protected_actual" ? ProtectedActualFulfillmentQueueSchema : FulfillmentQueueSchema).parse(body).items;
      if (sequence !== reloadSequence.current) return;
      const previous = previousItemIds.current;
      const newlyReady = previous ? nextItems.filter((item) => !previous.has(item.id)) : [];
      if (newlyReady.length) {
        const time = new Intl.DateTimeFormat("th-TH", {
          timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit",
        }).format(new Date());
        setReadyAnnouncement(`มีอาหารพร้อมนำส่ง ${newlyReady.length} รายการ · ${time}`);
      }
      previousItemIds.current = new Set(nextItems.map((item) => item.id));
      setItems(nextItems);
      setError("");
    } catch { if (sequence === reloadSequence.current) setError("โหลดคิวส่งอาหารไม่ได้ · ตรวจสอบสิทธิ์และลองอีกครั้ง"); }
    finally { if (sequence === reloadSequence.current) setLoading(false); }
  }, [scope]);

  useEffect(() => {
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void reload(); };
    void reload();
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const timer = window.setInterval(refreshWhenVisible, 10_000);
    return () => { document.removeEventListener("visibilitychange", refreshWhenVisible); window.clearInterval(timer); };
  }, [reload]);

  async function act(item: FulfillmentQueueItem, action: Action) {
    const input = FulfillmentActionInputSchema.parse({
      expectedRevision: item.revision,
      action,
      ...(action === "report_issue" ? { issueCode: issueCode[item.id] ?? "other" } : { quantity: quantity[item.id] ?? 1 }),
    });
    setBusyId(item.id); setError(""); setNotice("");
    try {
      const root = scope === "protected_actual" ? "/api/v1/staff/protected/actual/fulfillment" : "/api/v1/staff/fulfillment";
      const response = await fetch(`${root}/items/${encodeURIComponent(item.id)}/action`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken },
        body: JSON.stringify(input),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "The fulfillment action failed.");
      FulfillmentActionResultSchema.parse(body);
      setQuantity((current) => ({ ...current, [item.id]: 1 }));
      setNotice(action === "pickup" ? "บันทึกรับอาหารจากครัวแล้ว" : action === "deliver" ? "บันทึกส่งอาหารแล้ว" : "บันทึกรายงานปัญหาแล้ว");
      await reload();
    } catch (cause) {
      await reload();
      setError(cause instanceof Error ? cause.message : "บันทึกไม่ได้ · โหลดคิวล่าสุดก่อนลองอีกครั้ง");
    } finally { setBusyId(""); }
  }

  return <section className="staff-kitchen" aria-labelledby="fulfillment-title">
    <div className="staff-heading"><div><p className="staff-eyebrow">{scope === "protected_actual" ? "FULFILLMENT · PROTECTED ACTUAL" : "FULFILLMENT · LOCAL SYNTHETIC"}</p><h1 id="fulfillment-title">อาหารพร้อมรับและนำส่ง</h1></div><button className="staff-button staff-button--quiet" type="button" onClick={() => { setLoading(true); void reload(); }}>โหลดคิวใหม่</button></div>
    <p className="staff-kitchen__note">{scope === "protected_actual" ? "คิวจากรายการจริงที่ผ่านการยืนยันสิทธิ์และบันทึกในวันบริการที่เปิดอยู่" : "คิวตัวอย่างในเครื่อง"} · แสดงโต๊ะปลายทางและคำแนะนำการนำส่งโดยไม่เปิดเผยข้อมูลติดต่อ</p>
    {error && <p className="staff-error" role="alert">{error}</p>}{notice && <p className="staff-notice" role="status">{notice}</p>}
    {readyAnnouncement && <p className="staff-notice" role="status" aria-live="polite">{readyAnnouncement}</p>}
    {loading ? <p className="staff-empty" role="status">กำลังโหลดคิว…</p> : items.length ? <div className="staff-kitchen__grid">
      {items.map((item) => {
        const pickupRemaining = item.quantity - item.pickedUpQuantity;
        const deliveryRemaining = item.pickedUpQuantity - item.deliveredQuantity;
        const max = pickupRemaining > 0 ? pickupRemaining : deliveryRemaining;
        return <article className="staff-kitchen__card" data-item-id={item.id} key={item.id}>
          <header><div><p className="staff-eyebrow">{item.tableDisplay} · {item.zoneNames || "ไม่ระบุโซน"}</p><h2>{item.itemName}</h2></div><span className="staff-kitchen__status staff-kitchen__status--ready">พร้อมนำส่ง</span></header>
          <p className="staff-kitchen__quantity">× {item.quantity}{item.takeaway ? " · นำกลับ" : ""}</p>
          {item.optionChoices.length > 0 && <p className="staff-kitchen__instructions"><b>ตัวเลือก</b><br />{item.optionChoices.map((choice) => choice.name).join(", ")}</p>}
          {item.specialInstructions && <p className="staff-kitchen__instructions"><b>คำแนะนำ</b><br />{item.specialInstructions}</p>}
          <p className="staff-kitchen__time">รับจากครัว {item.pickedUpQuantity}/{item.quantity} · ส่งแล้ว {item.deliveredQuantity}/{item.quantity}</p>
          <label className="staff-fulfillment-quantity">จำนวน
            <input aria-label={`จำนวน ${item.itemName}`} type="number" min={1} max={max || item.quantity} value={quantity[item.id] ?? 1}
              onChange={(event) => setQuantity((current) => ({ ...current, [item.id]: Math.max(1, Math.min(Number(event.target.value) || 1, max || item.quantity)) }))} />
          </label>
          <div className="staff-kitchen__actions">
            {pickupRemaining > 0 && <button className="staff-button" type="button" disabled={busyId === item.id} onClick={() => void act(item, "pickup")}>รับจากครัว</button>}
            {deliveryRemaining > 0 && <button className="staff-button" type="button" disabled={busyId === item.id} onClick={() => void act(item, "deliver")}>ยืนยันส่งถึงโต๊ะ</button>}
            <label className="staff-fulfillment-issue">รายงานปัญหา
              <select aria-label={`ประเภทรายงาน ${item.itemName}`} value={issueCode[item.id] ?? "incorrect_item"}
                onChange={(event) => setIssueCode((current) => ({ ...current, [item.id]: event.target.value as "incorrect_item" | "damaged_item" | "other" }))}>
                <option value="incorrect_item">อาหารไม่ตรงรายการ</option><option value="damaged_item">อาหารเสียหาย</option><option value="other">อื่น ๆ</option>
              </select>
            </label>
            <button className="staff-button staff-button--quiet" type="button" disabled={busyId === item.id} onClick={() => void act(item, "report_issue")}>บันทึกปัญหา</button>
          </div>
        </article>;
      })}
    </div> : <div className="staff-empty"><h2>ไม่มีอาหารรอนำส่ง</h2><p>อาหารที่ครัวทำเสร็จจะปรากฏพร้อมโต๊ะปลายทางที่นี่</p></div>}
  </section>;
}
