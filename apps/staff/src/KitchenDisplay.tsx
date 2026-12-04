import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiErrorSchema,
  KitchenItemAvailabilityResultSchema,
  KitchenIssueAcknowledgeResultSchema,
  KitchenIssueCodeSchema,
  KitchenIssueInboxSchema,
  KitchenIssueReportResultSchema,
  KitchenQueueSchema,
  KitchenStationOperationsSchema,
  KitchenStationPauseResultSchema,
  KitchenTransitionResultSchema,
  PreparationStationsSettingsSchema,
  type AdminSession,
  type KitchenIssueCode,
  type KitchenIssueRecord,
  type KitchenQueueItem,
  type KitchenStationOperations,
  type PreparationStationsSettings,
} from "../../../packages/contracts/src";
import { ManagerOrderCorrection } from "./ManagerOrderCorrection";
import {
  notifyStaffWhenOffScreen,
  requestStaffNotificationPermission,
  staffNotificationPermission,
  type StaffNotificationPermission,
} from "./staff-notifications";
import { elapsedPreparationSeconds, formatPreparationElapsed } from "./kitchen-timing";
import "./kitchen-display.css";

type Action = "accept" | "start" | "ready" | "reject" | "delivered";

export function KitchenDisplay({ session, station = "food", protectedActual = false }: {
  session: AdminSession; station?: "food" | "beverage"; protectedActual?: boolean;
}) {
  const queuePath = station === "food" ? "kitchen" : "beverages";
  const staffApi = protectedActual ? "/api/v1/protected/staff" : "/api/v1/staff";
  const adminApi = protectedActual ? "/api/v1/protected/admin" : "/api/v1/admin";
  const isBeverage = station === "beverage";
  const [items, setItems] = useState<KitchenQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [rejectingId, setRejectingId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stationSettings, setStationSettings] = useState<PreparationStationsSettings | null>(null);
  const [operations, setOperations] = useState<KitchenStationOperations | null>(null);
  const [stationBusy, setStationBusy] = useState(false);
  const [availabilityBusyId, setAvailabilityBusyId] = useState("");
  const [issueCode, setIssueCode] = useState<KitchenIssueCode>("delay");
  const [reportingId, setReportingId] = useState("");
  const [kitchenIssues, setKitchenIssues] = useState<KitchenIssueRecord[]>([]);
  const [issueBusyId, setIssueBusyId] = useState("");
  const [newOrderAnnouncement, setNewOrderAnnouncement] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundNotice, setSoundNotice] = useState("");
  const [notificationPermission, setNotificationPermission] = useState<StaffNotificationPermission>(() => staffNotificationPermission());
  const [notificationNotice, setNotificationNotice] = useState("");
  const [clockNow, setClockNow] = useState(() => Date.now());
  const canPauseStation = session.capabilities.includes("*") || session.capabilities.includes("settings:write");
  const canReviewIssues = (session.user.role === "owner" || session.user.role === "manager") && canPauseStation;
  const canManageAvailability = session.capabilities.includes("*") || session.capabilities.includes(isBeverage ? "beverage:write" : "kitchen:write");
  const canCorrectOrders = !protectedActual && !isBeverage && session.user.role === "manager" && session.capabilities.includes("kitchen:write");
  const [correctingOrderId, setCorrectingOrderId] = useState("");
  const previousOrderIds = useRef<Set<string> | null>(null);
  const reloadSequence = useRef(0);
  const audioContext = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(false);
  const stationLabel = stationSettings?.stations.find((entry) => entry.key === station)?.displayNameTh
    ?? (isBeverage ? "คิวเตรียมเครื่องดื่ม" : "คิวครัวอาหาร");

  const reload = useCallback(async () => {
    const sequence = ++reloadSequence.current;
    try {
      const [queueResponse, operationsResponse, issuesResponse] = await Promise.all([
        fetch(`${staffApi}/${queuePath}/orders`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } }),
        fetch(`${staffApi}/${queuePath}/operations`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } }),
        canReviewIssues ? fetch(`${adminApi}/kitchen/issues`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } }) : Promise.resolve(null),
      ]);
      const [queueBody, operationsBody, issuesBody] = await Promise.all([
        queueResponse.json().catch(() => null), operationsResponse.json().catch(() => null),
        issuesResponse?.json().catch(() => null) ?? Promise.resolve(null),
      ]) as [unknown, unknown, unknown];
      if (!queueResponse.ok) throw new Error(ApiErrorSchema.safeParse(queueBody).success ? ApiErrorSchema.parse(queueBody).message : "Kitchen queue unavailable.");
      if (!operationsResponse.ok) throw new Error(ApiErrorSchema.safeParse(operationsBody).success ? ApiErrorSchema.parse(operationsBody).message : "Station controls unavailable.");
      if (issuesResponse && !issuesResponse.ok) throw new Error(ApiErrorSchema.safeParse(issuesBody).success ? ApiErrorSchema.parse(issuesBody).message : "Manager issue inbox unavailable.");
      const nextItems = KitchenQueueSchema.parse(queueBody).items;
      if (sequence !== reloadSequence.current) return;
      const nextOrderIds = new Set(nextItems.map((item) => item.orderId));
      const previous = previousOrderIds.current;
      if (previous) {
        const newlyArrived = [...nextOrderIds].filter((id) => !previous.has(id));
        if (newlyArrived.length > 0) {
          if (!isBeverage) {
            const countLabel = newlyArrived.length === 1
              ? "มีคำสั่งซื้ออาหารใหม่ 1 รายการ"
              : `มีคำสั่งซื้ออาหารใหม่ ${newlyArrived.length} รายการ`;
            const arrivedAt = new Intl.DateTimeFormat("th-TH", {
              timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit",
            }).format(new Date());
            setNewOrderAnnouncement(`${countLabel} · เวลา ${arrivedAt}`);
            if (soundEnabledRef.current) playNewOrderCue(audioContext.current);
          }
          notifyStaffWhenOffScreen("kitchen");
        }
      }
      previousOrderIds.current = nextOrderIds;
      setItems(nextItems);
      setOperations(KitchenStationOperationsSchema.parse(operationsBody));
      if (issuesResponse) setKitchenIssues(KitchenIssueInboxSchema.parse(issuesBody).issues);
      setError("");
    } catch { if (sequence === reloadSequence.current) setError("โหลดคิวครัวไม่ได้ · ตรวจสอบสิทธิ์และลองอีกครั้ง"); }
    finally { if (sequence === reloadSequence.current) setLoading(false); }
  }, [adminApi, canReviewIssues, isBeverage, queuePath, staffApi]);

  useEffect(() => {
    let active = true;
    let timer = 0;
    const refreshWhenAvailable = () => {
      if (!active) return;
      const visible = document.visibilityState === "visible";
      if (visible || staffNotificationPermission() === "granted") void reload();
      timer = window.setTimeout(refreshWhenAvailable, visible ? 10_000 : 60_000);
    };
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void reload(); };
    refreshWhenAvailable();
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [reload]);

  useEffect(() => {
    let active = true;
    void loadPreparationStationSettings(protectedActual).then((configuredStations) => {
      if (active && configuredStations) setStationSettings(configuredStations);
    });
    return () => { active = false; };
  }, [protectedActual, queuePath]);

  useEffect(() => () => {
    soundEnabledRef.current = false;
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setClockNow(Date.now());
    }, 5_000);
    return () => window.clearInterval(timer);
  }, []);

  async function toggleSound() {
    if (soundEnabled) {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      const context = audioContext.current;
      audioContext.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
      setSoundNotice("ปิดเสียงแจ้งเตือนแล้ว");
      return;
    }
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      setSoundNotice("เบราว์เซอร์นี้ไม่รองรับเสียงแจ้งเตือน");
      return;
    }
    try {
      const context = audioContext.current ?? new AudioContextConstructor();
      audioContext.current = context;
      await context.resume();
      if (context.state !== "running") throw new Error("Audio remains suspended");
      soundEnabledRef.current = true;
      setSoundEnabled(true);
      setSoundNotice("เปิดเสียงแจ้งเตือนแล้ว");
    } catch {
      setSoundNotice("เปิดเสียงไม่ได้ · ตรวจสอบการตั้งค่าเสียงของเบราว์เซอร์");
    }
  }

  async function enableOffScreenNotifications() {
    const permission = await requestStaffNotificationPermission();
    setNotificationPermission(permission);
    setNotificationNotice(permission === "granted" ? "เปิดการแจ้งเตือนของเบราว์เซอร์แล้ว · ต้องเปิดหน้าคิวทิ้งไว้" :
      permission === "denied" ? "เบราว์เซอร์ปิดการแจ้งเตือนไว้ · เปลี่ยนสิทธิ์ได้ในการตั้งค่าเบราว์เซอร์" :
        permission === "unsupported" ? "เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน" : "ยังไม่ได้อนุญาตการแจ้งเตือน");
  }

  async function transition(item: KitchenQueueItem, action: Action) {
    if (action === "reject" && !reason.trim()) { setError("ระบุเหตุผลก่อนปฏิเสธรายการ"); return; }
    setBusyId(item.id); setError(""); setNotice("");
    try {
      const response = await fetch(`${staffApi}/${queuePath}/items/${encodeURIComponent(item.id)}/transition`, {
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

  async function setStationPaused(paused: boolean) {
    if (!operations) return;
    setStationBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${staffApi}/${queuePath}/pause`, {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken },
        body: JSON.stringify({ expectedRevision: operations.revision, paused }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Station control update failed.");
      KitchenStationPauseResultSchema.parse(body);
      setNotice(paused ? "พักรับออเดอร์ใหม่แล้ว · รายการในคิวยังดำเนินต่อได้" : "เปิดรับออเดอร์ใหม่แล้ว");
      await reload();
    } catch (cause) { await reload(); setError(cause instanceof Error ? cause.message : "บันทึกสถานะสถานีไม่ได้"); }
    finally { setStationBusy(false); }
  }

  async function setItemSoldOut(item: KitchenStationOperations["items"][number], soldOut: boolean) {
    setAvailabilityBusyId(item.id); setError(""); setNotice("");
    try {
      const response = await fetch(`${staffApi}/${queuePath}/items/${encodeURIComponent(item.id)}/availability`, {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken },
        body: JSON.stringify({ expectedRevision: item.revision, soldOut }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Item availability update failed.");
      KitchenItemAvailabilityResultSchema.parse(body);
      setNotice(soldOut ? "ระงับรับออเดอร์รายการนี้แล้ว" : "เปิดรับออเดอร์รายการนี้แล้ว");
      await reload();
    } catch (cause) { await reload(); setError(cause instanceof Error ? cause.message : "บันทึกสถานะรายการไม่ได้"); }
    finally { setAvailabilityBusyId(""); }
  }

  async function reportIssue(item: KitchenQueueItem) {
    setBusyId(item.id); setError(""); setNotice("");
    try {
      const response = await fetch(`${staffApi}/${queuePath}/items/${encodeURIComponent(item.id)}/issues`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken, "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedRevision: item.revision, issueCode }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Issue report failed.");
      KitchenIssueReportResultSchema.parse(body);
      setNotice("ส่งรายงานให้ผู้จัดการแล้ว · รายการเตรียมยังดำเนินต่อได้");
      setReportingId("");
      await reload();
    } catch (cause) { await reload(); setError(cause instanceof Error ? cause.message : "ส่งรายงานไม่ได้ · โหลดคิวล่าสุดก่อนลองอีกครั้ง"); }
    finally { setBusyId(""); }
  }

  async function acknowledgeIssue(issue: KitchenIssueRecord) {
    setIssueBusyId(issue.id); setError(""); setNotice("");
    try {
      const response = await fetch(`${adminApi}/kitchen/issues/${encodeURIComponent(issue.id)}/acknowledge`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": session.csrfToken, "Idempotency-Key": crypto.randomUUID() },
        body: "{}",
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(ApiErrorSchema.safeParse(body).success ? ApiErrorSchema.parse(body).message : "Issue acknowledgement failed.");
      KitchenIssueAcknowledgeResultSchema.parse(body);
      setNotice("รับทราบรายงานครัวแล้ว");
      await reload();
    } catch (cause) { await reload(); setError(cause instanceof Error ? cause.message : "รับทราบไม่ได้ · โหลดข้อมูลล่าสุดก่อนลองอีกครั้ง"); }
    finally { setIssueBusyId(""); }
  }

  return <section className="staff-kitchen" aria-labelledby="preparation-title">
    <div className="staff-heading"><div><p className="staff-eyebrow">{protectedActual ? "PREPARATION · PROTECTED STAGING" : "PREPARATION · LOCAL SYNTHETIC"}</p><h1 id="preparation-title">{stationLabel}</h1></div><div className="staff-kitchen__controls">
      {!isBeverage && <button className="staff-button staff-button--quiet" type="button" aria-pressed={soundEnabled} onClick={() => void toggleSound()}>{soundEnabled ? "ปิดเสียงแจ้งเตือน" : "เปิดเสียงแจ้งเตือน"}</button>}
      <button className="staff-button staff-button--quiet" type="button" disabled={notificationPermission !== "default"} aria-pressed={notificationPermission === "granted"} onClick={() => void enableOffScreenNotifications()}>
        {notificationPermission === "granted" ? "เปิดการแจ้งเตือนนอกจอแล้ว" : notificationPermission === "denied" ? "อนุญาตแจ้งเตือนในการตั้งค่าเบราว์เซอร์" : notificationPermission === "unsupported" ? "เบราว์เซอร์ไม่รองรับการแจ้งเตือน" : "เปิดการแจ้งเตือนเมื่อลดหน้าต่าง"}
      </button>
      <button className="staff-button staff-button--quiet" type="button" onClick={() => { setLoading(true); void reload(); }}>โหลดคิวใหม่</button>
    </div></div>
    <p className="staff-kitchen__note">{protectedActual
      ? "ข้อมูลจริงในสภาพแวดล้อม staging · ยังไม่เปิดใช้กับการปฏิบัติงานของร้านจริง"
      : "ข้อมูลสังเคราะห์สำหรับทดสอบ · ระบบไม่แสดงการเตรียมอาหารหรือส่งออเดอร์ให้ร้านจริง"}</p>
    {notificationNotice && <p className="staff-kitchen__sound-status" role="status">{notificationNotice}</p>}
    <p className="staff-kitchen__sound-status">การแจ้งเตือนนอกจอเป็นแบบ best-effort; เปิดหน้านี้ค้างไว้ และระบบปฏิบัติการอาจพักแท็บเบื้องหลัง</p>
    {!isBeverage && soundNotice && <p className="staff-kitchen__sound-status" role="status">{soundNotice}</p>}
    {!isBeverage && newOrderAnnouncement && <div className="staff-kitchen__new-order"><p role="status" aria-live="polite" aria-atomic="true">{newOrderAnnouncement}</p>
      <button className="staff-button staff-button--quiet" type="button" onClick={() => setNewOrderAnnouncement("")}>ปิดการแจ้งเตือน</button>
    </div>}
    {canReviewIssues && <section className="staff-kitchen__issues" aria-labelledby="kitchen-issues-title">
      <div><p className="staff-eyebrow">MANAGER · IN-APP ALERTS</p><h2 id="kitchen-issues-title">รายงานปัญหาครัวที่รอรับทราบ</h2></div>
      {kitchenIssues.length ? <ul>{kitchenIssues.map((issue) => <li key={issue.id}>
        <div><strong>{issue.itemName}</strong><span> · {issue.orderId} · {kitchenIssueLabel(issue.issueCode)} · {kitchenIssueStatus(issue.itemStatus)}</span>
          <small>รายงาน {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }).format(new Date(issue.reportedAt))}</small></div>
        <button className="staff-button staff-button--quiet" type="button" disabled={issueBusyId === issue.id} onClick={() => void acknowledgeIssue(issue)}>รับทราบแล้ว</button>
      </li>)}</ul> : <p>ไม่มีรายงานที่รอรับทราบ</p>}
    </section>}
    {error && <p className="staff-error" role="alert">{error}</p>}{notice && <p className="staff-notice" role="status">{notice}</p>}
    {correctingOrderId && <ManagerOrderCorrection orderId={correctingOrderId} session={session}
      onCancel={() => setCorrectingOrderId("")}
      onSaved={() => { setCorrectingOrderId(""); setNotice("บันทึกการแก้ไขแล้ว · โหลดคิวล่าสุดแล้ว"); void reload(); }} />}
    {operations && <section className="staff-kitchen__operations" aria-label="การรับออเดอร์ของสถานี">
      <div><h2>สถานะการรับออเดอร์</h2><p>{operations.paused ? "พักรับออเดอร์ใหม่ · รายการที่รับแล้วในคิวยังคงดำเนินต่อได้" : "เปิดรับออเดอร์ใหม่"}</p></div>
      {canPauseStation && <button className={`staff-button${operations.paused ? "" : " staff-button--quiet"}`} disabled={stationBusy} type="button" onClick={() => void setStationPaused(!operations.paused)}>
        {operations.paused ? "เปิดรับออเดอร์ใหม่" : "พักรับออเดอร์ใหม่"}
      </button>}
      <div className="staff-kitchen__availability"><h3>สถานะรายการขายของสถานี</h3>
        {operations.items.length ? <ul>{operations.items.map((item) => <li data-item-id={item.id} key={item.id}>
          <span>{item.name}{item.publishedSoldOut ? " · ปิดขายตามเมนูที่เผยแพร่" : item.soldOut ? " · ขายหมดชั่วคราว" : ""}</span>
          {canManageAvailability && !item.publishedSoldOut && <button className="staff-button staff-button--quiet" disabled={availabilityBusyId === item.id} type="button" onClick={() => void setItemSoldOut(item, !item.soldOut)}>
            {item.soldOut ? "คืนสถานะขายได้" : "ระงับขายชั่วคราว"}
          </button>}
        </li>)}</ul> : <p>ไม่มีรายการเผยแพร่สำหรับสถานีนี้</p>}
      </div>
    </section>}
    {loading ? <p className="staff-empty" role="status">กำลังโหลดคิว…</p> : items.length ? <div className="staff-kitchen__grid">
      {items.map((item, index) => <article className={`staff-kitchen__card${item.delayReportedAt ? " staff-kitchen__card--delay-reported" : ""}`} data-delay-reported={item.delayReportedAt ? "true" : "false"} key={item.id}>
        <header><div><p className="staff-eyebrow">{item.tableDisplay} · {item.zoneNames}</p><h2>{item.itemName}</h2></div><span className={`staff-kitchen__status staff-kitchen__status--${item.status}`}>{kitchenStatus(item.status)}</span></header>
        <p className="staff-kitchen__quantity">× {item.quantity}{item.takeaway ? " · นำกลับ" : ""}</p>
        {item.optionChoices.length > 0 && <p className="staff-kitchen__instructions"><b>ตัวเลือก</b><br />{item.optionChoices.map((choice) => choice.name).join(", ")}</p>}
        {item.specialInstructions && <p className="staff-kitchen__instructions"><b>คำขอเพิ่มเติม</b><br />{item.specialInstructions}</p>}
        <p className="staff-kitchen__time">รับรายการ {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(item.createdAt))}{item.preparationStartedAt ? ` · เริ่ม ${new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(item.preparationStartedAt))}` : ""}</p>
        {item.preparationStartedAt && <p className="staff-kitchen__elapsed"><span>เวลาเตรียมที่ผ่านไป</span><strong aria-label={`เวลาเตรียม ${formatPreparationElapsed(elapsedPreparationSeconds(item.preparationStartedAt, clockNow))}`}>{formatPreparationElapsed(elapsedPreparationSeconds(item.preparationStartedAt, clockNow))}</strong></p>}
        {item.delayReportedAt && <p className="staff-kitchen__delay-reported"><strong>รายงานล่าช้า · รอผู้จัดการรับทราบ</strong><span>{new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(item.delayReportedAt))}</span></p>}
        {(!isBeverage || protectedActual) && (item.status === "accepted" || item.status === "preparing") && (reportingId === item.id
          ? <div className="staff-kitchen__issue-form">
            <label htmlFor={`issue-code-${item.id}`}>ประเภทปัญหา<select id={`issue-code-${item.id}`} value={issueCode} onChange={(event) => setIssueCode(KitchenIssueCodeSchema.parse(event.target.value))}>
              <option value="delay">เตรียมล่าช้า</option><option value="equipment">อุปกรณ์</option><option value="ingredient">วัตถุดิบ</option><option value="quality">คุณภาพ</option><option value="other">อื่น ๆ</option>
            </select></label>
            <button className="staff-button staff-button--quiet" type="button" disabled={busyId === item.id} onClick={() => void reportIssue(item)}>ส่งรายงานให้ผู้จัดการ</button>
            <button className="staff-button staff-button--quiet" type="button" disabled={busyId === item.id} onClick={() => setReportingId("")}>ยกเลิก</button>
          </div>
          : <button className="staff-button staff-button--quiet" type="button" disabled={busyId === item.id} onClick={() => { setError(""); setReportingId(item.id); }}>รายงานล่าช้าหรือปัญหา</button>)}
        {rejectingId === item.id && <label className="staff-kitchen__reason"><span>เหตุผลที่ปฏิเสธ</span><textarea rows={2} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
        <div className="staff-kitchen__actions">
          {item.status === "submitted" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "accept")}>รับรายการ</button>}
          {item.status === "accepted" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "start")}>เริ่มเตรียม</button>}
          {item.status === "preparing" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "ready")}>{isBeverage ? "เครื่องดื่มพร้อม" : "อาหารพร้อม"}</button>}
          {isBeverage && item.status === "ready" && <button className="staff-button" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "delivered")}>ส่งมอบเครื่องดื่ม</button>}
          {(item.status === "submitted" || item.status === "accepted") && (rejectingId === item.id
            ? <button className="staff-button staff-button--danger" disabled={busyId === item.id} type="button" onClick={() => void transition(item, "reject")}>ยืนยันปฏิเสธ</button>
            : <button className="staff-button staff-button--quiet" disabled={busyId === item.id} type="button" onClick={() => { setError(""); setRejectingId(item.id); setReason(""); }}>ปฏิเสธรายการ</button>)}
          {canCorrectOrders && items.findIndex((candidate) => candidate.orderId === item.orderId) === index
            && <button className="staff-button staff-button--quiet" type="button" onClick={() => setCorrectingOrderId(item.orderId)}>แก้ไขคำสั่งโดยผู้จัดการ</button>}
        </div>
      </article>)}
    </div> : <div className="staff-empty"><h2>ไม่มีรายการในคิวครัว</h2><p>รายการอาหารที่สั่งจากโต๊ะปัจจุบันจะแสดงที่นี่</p></div>}
  </section>;
}

function playNewOrderCue(context: AudioContext | null) {
  if (!context || context.state !== "running") return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime;
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(660, start);
  oscillator.frequency.setValueAtTime(880, start + 0.12);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.06, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + 0.32);
}

async function loadPreparationStationSettings(protectedActual: boolean) {
  try {
    const response = await fetch(`${protectedActual ? "/api/v1/protected/staff" : "/api/v1/staff"}/preparation-stations`, {
      credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return PreparationStationsSettingsSchema.parse(await response.json());
  } catch { return null; }
}

function kitchenStatus(status: KitchenQueueItem["status"]) {
  return ({ submitted: "รับคำสั่งใหม่", accepted: "รับเข้าคิวแล้ว", preparing: "กำลังเตรียม", ready: "พร้อมส่ง" })[status];
}

function kitchenIssueStatus(status: KitchenIssueRecord["itemStatus"]) {
  return ({ submitted: "รับคำสั่งใหม่", accepted: "รับเข้าคิวแล้ว", preparing: "กำลังเตรียม", ready: "พร้อมส่ง",
    rejected: "ปฏิเสธแล้ว", cancelled: "ยกเลิกแล้ว", corrected: "แก้ไขแล้ว", delivered: "ส่งมอบแล้ว" })[status];
}

function kitchenIssueLabel(code: KitchenIssueCode) {
  return ({ delay: "เตรียมล่าช้า", equipment: "อุปกรณ์", ingredient: "วัตถุดิบ", quality: "คุณภาพ", other: "อื่น ๆ" })[code];
}
