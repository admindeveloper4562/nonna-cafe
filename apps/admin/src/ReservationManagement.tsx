import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { AdminSession, ProtectedReservationZoneOption, ReservationArrivalOptions, ReservationStaffRecord, ReservationStaffSummary } from "../../../packages/contracts/src";
import {
  draftReservationPolicy,
  getReservationConfiguration,
  getStaffReservationsForCurrentSession,
  getStaffReservationsInScope,
  getStaffReservationInScope,
  getReservationArrivalOptionsInScope,
  arriveProtectedReservation,
  updateProtectedStaffReservation,
  type ReservationScope,
  transitionReservationPolicy,
  updateReservationZone,
  createReservationWindow,
  updateReservationWindow,
  createReservationBlackout,
  updateReservationBlackout,
  updateStaffReservation,
} from "../../../src/client/staff-reservation-api";
import {
  getNotificationQueue,
  getRmsNotificationQueue,
  deliverRmsNotification,
  processRmsNotification,
  processSyntheticNotifications,
  retrySyntheticNotification,
  sendReservationEmail,
  type NotificationQueue,
  type RmsNotificationQueue,
} from "../../../src/client/operations-api";
import { PrivateEventManagement } from "./PrivateEventManagement";

type Configuration = Awaited<ReturnType<typeof getReservationConfiguration>>;
type View = "calendar" | "pending" | "history" | "settings" | "notifications" | "private-events";

export function ReservationManagement({ session }: { session: AdminSession }) {
  const [view, setView] = useState<View>("calendar");
  const [date, setDate] = useState(bangkokDate(0));
  const [statusFilter, setStatusFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ReservationStaffSummary[]>([]);
  const [scope, setScope] = useState<ReservationScope | null>(null);
  const [detail, setDetail] = useState<ReservationStaffRecord | null>(null);
  const [arrivalOptions, setArrivalOptions] = useState<(ReservationArrivalOptions & { reservationId: string }) | null>(null);
  const [arrivalTableIds, setArrivalTableIds] = useState<string[]>([]);
  const [arrivalOptionsError, setArrivalOptionsError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [configuration, setConfiguration] = useState<Configuration | null>(null);
  const [weekCounts, setWeekCounts] = useState<Record<string, number>>({});
  const [zoneId, setZoneId] = useState("zone-test-a");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canWrite = session.capabilities.includes("reservations:write") || session.capabilities.includes("*");
  const canConfigure = session.user.role === "owner" || session.user.role === "manager";
  const listStatus = scope === "protected_actual" ? (view === "pending" ? "pending" : view === "history" ? "arrived" : statusFilter)
    : view === "pending" ? "pending" : statusFilter;
  const fixedStatusFilter = view === "pending" || (scope === "protected_actual" && view === "history");
  const statusFilterValue = fixedStatusFilter ? (view === "pending" ? "pending" : "arrived") : statusFilter;
  const [actualZones, setActualZones] = useState<ProtectedReservationZoneOption[]>([]);

  const reload = useCallback(async () => {
    try {
      const loaded = scope
        ? { scope, result: await getStaffReservationsInScope(scope, date, listStatus || undefined, zoneFilter || undefined) }
        : await getStaffReservationsForCurrentSession(date, listStatus || undefined, zoneFilter || undefined);
      setScope(loaded.scope);
      if (loaded.scope === "protected_actual" && scope !== loaded.scope) { setView("calendar"); setStatusFilter(""); }
      setItems(loaded.result.items);
      setActualZones("zones" in loaded.result ? loaded.result.zones as ProtectedReservationZoneOption[] : []);
      setError("");
    } catch {
      setError("โหลดรายการสำรองที่นั่งไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง");
    } finally {
      setLoading(false);
    }
  }, [date, listStatus, zoneFilter, scope]);

  const reloadConfig = useCallback(async () => {
    try { setConfiguration(await getReservationConfiguration()); }
    catch { setError("โหลดการตั้งค่าสังเคราะห์ไม่ได้"); }
  }, []);

  useEffect(() => {
    let active = true;
    const pending = scope
      ? getStaffReservationsInScope(scope, date, listStatus || undefined, zoneFilter || undefined)
        .then((result) => ({ scope, result }))
      : getStaffReservationsForCurrentSession(date, listStatus || undefined, zoneFilter || undefined);
    void pending.then((loaded) => {
      if (!active) return;
      setScope(loaded.scope);
      if (loaded.scope === "protected_actual" && scope !== loaded.scope) { setView("calendar"); setStatusFilter(""); }
      setItems(loaded.result.items);
      setActualZones("zones" in loaded.result ? loaded.result.zones as ProtectedReservationZoneOption[] : []);
      setError("");
      setLoading(false);
    }).catch(() => {
      if (active) { setError("โหลดรายการสำรองที่นั่งไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); setLoading(false); }
    });
    return () => { active = false; };
  }, [date, listStatus, zoneFilter, scope]);
  useEffect(() => {
    if (scope !== "synthetic") return;
    let active = true;
    void getReservationConfiguration().then((result) => { if (active) setConfiguration(result); })
      .catch(() => { if (active) setError("โหลดการตั้งค่าสังเคราะห์ไม่ได้"); });
    return () => { active = false; };
  }, [scope]);

  const days = useMemo(() => weekDates(date), [date]);
  useEffect(() => {
    if (!scope) return;
    let active = true;
    void Promise.all(days.map(async (day) => [day, (await getStaffReservationsInScope(scope, day)).items.length] as const))
      .then((counts) => { if (active) setWeekCounts(Object.fromEntries(counts)); })
      .catch(() => { if (active) setWeekCounts({}); });
    return () => { active = false; };
  }, [days, scope]);

  useEffect(() => {
    if (!selectedId || !scope) return;
    let active = true;
    void getStaffReservationInScope(scope, selectedId).then((record) => {
      if (active) { setDetail(record); setZoneId(record.zoneId ?? (scope === "protected_actual" ? "" : "zone-test-a")); }
    }).catch(() => { if (active) { setDetail(null); setError("เปิดรายละเอียดรายการไม่ได้"); } });
    return () => { active = false; };
  }, [selectedId, items, scope]);

  const arrivalDetailId = detail?.id;
  const arrivalDetailStatus = detail?.status;
  useEffect(() => {
    if (!arrivalDetailId || arrivalDetailStatus !== "confirmed" || !scope) return;
    let active = true;
    void getReservationArrivalOptionsInScope(scope, arrivalDetailId).then((options) => {
      if (active) { setArrivalOptions({ ...options, reservationId: arrivalDetailId }); setArrivalTableIds([]); setArrivalOptionsError(""); }
    }).catch(() => {
      if (active) setArrivalOptionsError("โหลดโต๊ะว่างสำหรับรายการนี้ไม่ได้");
    });
    return () => { active = false; };
  }, [arrivalDetailId, arrivalDetailStatus, scope]);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return query ? items.filter((item) => `${item.reference} ${item.requestedTimeLocal} ${item.partySize}`.toLocaleLowerCase().includes(query)) : items;
  }, [items, search]);

  const currentArrivalOptions = arrivalOptions?.reservationId === detail?.id && detail?.status === "confirmed" ? arrivalOptions : null;
  const selectedArrivalTables = currentArrivalOptions?.tables.filter((table) => arrivalTableIds.includes(table.id)) ?? [];
  const arrivalCapacity = selectedArrivalTables.reduce((sum, table) => sum + table.capacity, 0);
  const arrivalPairs = new Set((currentArrivalOptions?.compatiblePairs ?? []).map(({ firstTableId, secondTableId }) => [firstTableId, secondTableId].sort().join("\0")));
  const arrivalCompatible = selectedArrivalTables.every((table, index) => selectedArrivalTables.slice(index + 1).every((other) => arrivalPairs.has([table.id, other.id].sort().join("\0"))));
  const canSeatArrival = Boolean(currentArrivalOptions && selectedArrivalTables.length && arrivalCapacity >= currentArrivalOptions.partySize && arrivalCompatible);

  async function changeStatus(action: "confirm" | "decline" | "cancel" | "arrived" | "no_show") {
    if (!detail) return;
    if (action === "arrived" && !canSeatArrival) {
      setError("เลือกโต๊ะว่างที่เข้ากันและมีที่นั่งเพียงพอก่อนบันทึกแขกมาถึง");
      return;
    }
    if (["decline", "cancel", "no_show"].includes(action) && !window.confirm("ยืนยันการเปลี่ยนสถานะรายการนี้หรือไม่?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (scope === "protected_actual") {
        if (action === "arrived") {
          await arriveProtectedReservation(detail.id, { expectedRevision: detail.revision, tableIds: arrivalTableIds }, session.csrfToken);
        } else {
          await updateProtectedStaffReservation(detail.id, {
            expectedRevision: detail.revision,
            action,
            reasonCode: action === "confirm" ? "staff_accepted" : "staff_declined",
            zoneId: action === "confirm" ? zoneId : null,
          }, session.csrfToken);
        }
      } else {
        await updateStaffReservation(detail.id, {
          expectedRevision: detail.revision,
          action,
          reasonCode: ({ confirm: "staff_accepted", decline: "staff_declined", cancel: "staff_cancelled", arrived: "guest_arrived", no_show: "guest_no_show" })[action],
          zoneId: action === "confirm" ? zoneId : null,
          ...(action === "arrived" ? { tableIds: arrivalTableIds } : {}),
        }, session.csrfToken);
      }
      setNotice("บันทึกสถานะและประวัติการทำรายการแล้ว");
      await reload();
      setDetail(await getStaffReservationInScope(scope ?? "synthetic", detail.id).catch(() => null));
    } catch {
      setError("รายการเปลี่ยนหรือความจุไม่พอ โหลดสถานะล่าสุดก่อนลองอีกครั้ง");
      await reload();
    } finally { setBusy(false); }
  }

  async function saveZone(event: FormEvent<HTMLFormElement>, zone: Configuration["zones"][number]) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      await updateReservationZone(zone.id, {
        expectedRevision: zone.revision,
        nameTh: String(fields.get("nameTh")),
        nameEn: String(fields.get("nameEn")),
        capacity: Number(fields.get("capacity")),
        active: fields.get("active") === "on",
      }, session.csrfToken);
      await reloadConfig(); setNotice("บันทึกโซนตัวอย่างแล้ว");
    } catch { setError("บันทึกไม่ได้: รายการอาจเปลี่ยนหรือมีการจัดที่นั่งที่ใช้ความจุนี้อยู่"); }
    finally { setBusy(false); }
  }

  async function saveWindow(event: FormEvent<HTMLFormElement>, window: Configuration["serviceWindows"][number]) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      await updateReservationWindow(window.id, {
        expectedRevision: window.revision,
        zoneId: String(fields.get("zoneId") || "") || null,
        weekday: Number(fields.get("weekday")),
        startsAtLocal: String(fields.get("startsAtLocal")),
        endsAtLocal: String(fields.get("endsAtLocal")),
        durationMinutes: Number(fields.get("durationMinutes")),
        active: fields.get("active") === "on",
      }, session.csrfToken);
      await reloadConfig(); setNotice("บันทึกช่วงเวลาจำลองแล้ว");
    } catch { setError("บันทึกไม่ได้: revision อาจเปลี่ยนหรือมีการจองที่ยืนยันแล้วในช่วงนี้"); }
    finally { setBusy(false); }
  }

  async function addWindow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setError(""); setNotice("");
    try {
      await createReservationWindow({
        zoneId: String(fields.get("zoneId") || "") || null,
        weekday: Number(fields.get("weekday")),
        startsAtLocal: String(fields.get("startsAtLocal")),
        endsAtLocal: String(fields.get("endsAtLocal")),
        durationMinutes: Number(fields.get("durationMinutes")),
        active: fields.get("active") === "on",
      }, session.csrfToken);
      await reloadConfig(); form.reset(); setNotice("เพิ่มช่วงเวลาจำลองแล้ว");
    } catch { setError("เพิ่มไม่ได้: ตรวจเวลาและโซน หรืออาจมีช่วงเริ่มต้นเดียวกันอยู่แล้ว"); }
    finally { setBusy(false); }
  }

  async function addBlackout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setError(""); setNotice("");
    try {
      await createReservationBlackout({ businessDate: String(fields.get("businessDate")), zoneId: String(fields.get("zoneId") || "") || null, reasonCode: String(fields.get("reasonCode")) }, session.csrfToken);
      await reloadConfig(); form.reset(); setNotice("เพิ่มวันปิดบริการจำลองแล้ว");
    } catch { setError("เพิ่มวันปิดไม่ได้: อาจมีรายการในวันนั้นที่ยืนยันและจัดที่นั่งแล้ว"); }
    finally { setBusy(false); }
  }

  async function toggleBlackout(blackout: Configuration["blackouts"][number]) {
    if (!blackout.active && !window.confirm("ยืนยันเปิดรับคำขอในวันปิดบริการจำลองนี้หรือไม่?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await updateReservationBlackout(blackout.id, { expectedRevision: blackout.revision, active: !blackout.active }, session.csrfToken);
      await reloadConfig(); setNotice(blackout.active ? "ปิดใช้งานวันปิดบริการแล้ว" : "เปิดใช้งานวันปิดบริการแล้ว");
    } catch { setError("บันทึกไม่ได้: revision อาจเปลี่ยนหรือรายการยืนยันแล้วขัดแย้งกับการตั้งค่านี้"); }
    finally { setBusy(false); }
  }

  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configuration) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await draftReservationPolicy({
        ...configuration.latestPolicy,
        expectedRevision: configuration.latestPolicyRevision,
        enabled: fields.get("enabled") === "on",
        minLeadMinutes: Number(fields.get("minLeadMinutes")),
        maxAdvanceDays: Number(fields.get("maxAdvanceDays")),
        minPartySize: Number(fields.get("minPartySize")),
        maxPartySize: Number(fields.get("maxPartySize")),
        defaultDurationMinutes: Number(fields.get("defaultDurationMinutes")),
        cancellationDeadlineMinutes: Number(fields.get("cancellationDeadlineMinutes")),
      }, session.csrfToken);
      await reloadConfig(); setNotice(`บันทึก revision ${result.revision} เป็นร่างแล้ว`);
    } catch { setError("บันทึกร่างนโยบายไม่ได้ กรุณาโหลดเวอร์ชันล่าสุด"); }
    finally { setBusy(false); }
  }

  async function transitionPolicy(action: "approve" | "publish") {
    if (!configuration) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await transitionReservationPolicy(configuration.latestPolicyRevision, action, configuration.latestPolicyRevision, session.csrfToken);
      await reloadConfig(); setNotice(`นโยบายตัวอย่างเปลี่ยนเป็น ${result.state} แล้ว`);
    } catch { setError("เปลี่ยนสถานะนโยบายไม่ได้ กรุณาตรวจ revision และสิทธิ์"); }
    finally { setBusy(false); }
  }

  const tabs: { id: View; label: string }[] = scope === "protected_actual" ? [
    { id: "pending", label: "รอตรวจสอบ" },
    { id: "calendar", label: "รายการจอง" },
    { id: "history", label: "มาถึงแล้ว" },
  ] : [
    { id: "calendar", label: "ปฏิทิน / รายวัน" },
    { id: "pending", label: "รออนุมัติ" },
    { id: "history", label: "ประวัติ" },
    { id: "settings", label: "ความจุและนโยบาย" },
    { id: "notifications", label: "การแจ้งเตือน" },
    ...(canConfigure ? [{ id: "private-events" as const, label: "งานเลี้ยงส่วนตัว" }] : []),
  ];
  const reservationZones = scope === "protected_actual" ? actualZones : configuration?.zones ?? [];

  return (
    <section className="admin-view admin-reservations">
      <ReservationPageHeading eyebrow={scope === "protected_actual" ? "พื้นที่ปฏิบัติการที่ได้รับการป้องกัน" : "ปฏิบัติการในเครื่อง · synthetic"}
        title="สำรองที่นั่ง" note={scope === "protected_actual" ? "ข้อมูลจริงจะแสดงเมื่อระบบป้องกันและคุณลักษณะการปฏิบัติงานได้รับการเปิดใช้งานอย่างชัดเจน" : "ข้อมูลนี้ใช้ทดสอบระบบเท่านั้น ไม่ใช่รายการหรือนโยบายของร้านจริง"} />
      <nav className="admin-res-tabs" aria-label="ส่วนจัดการสำรองที่นั่ง">
        {tabs.map((tab) => <button key={tab.id} className={view === tab.id ? "is-active" : ""} aria-current={view === tab.id ? "page" : undefined} type="button" onClick={() => {
          setView(tab.id); setError("");
          if (tab.id === "pending") setStatusFilter("pending");
          else setStatusFilter("");
        }}>{tab.label}</button>)}
      </nav>
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}

      {scope !== "protected_actual" && view === "private-events" ? <PrivateEventManagement session={session} /> : scope !== "protected_actual" && view === "notifications" ? <NotificationPanel session={session} /> : scope !== "protected_actual" && view === "settings" ? (
        <ReservationSettingsPanel configuration={configuration} canConfigure={canConfigure} busy={busy} session={session} onSaveZone={saveZone} onSaveWindow={saveWindow} onAddWindow={addWindow} onAddBlackout={addBlackout} onToggleBlackout={toggleBlackout} onSavePolicy={savePolicy} onTransition={transitionPolicy} />
      ) : <>
        <div className="admin-res-calendar" aria-label="เลือกวันสำรองที่นั่ง">
          {days.map((day) => <button key={day} type="button" className={date === day ? "is-active" : ""} aria-pressed={date === day} onClick={() => { setDate(day); setLoading(true); }}>
            <small>{new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "Asia/Bangkok" }).format(new Date(`${day}T12:00:00+07:00`))}</small><b>{day.slice(-2)}</b><span>{weekCounts[day] ?? "—"} รายการ</span>
          </button>)}
          <label>เลือกวันที่<input type="date" value={date} onChange={(event) => { setDate(event.target.value); setLoading(true); }} /></label>
        </div>
        <div className="admin-res-filters">
          <label>สถานะ<select value={statusFilterValue} disabled={fixedStatusFilter} onChange={(event) => { setStatusFilter(event.target.value); setLoading(true); }}>
            <option value="">ทุกสถานะ</option>{scope === "protected_actual" ? <><option value="pending">รอตรวจสอบ</option><option value="confirmed">ยืนยันแล้ว</option><option value="arrived">มาถึงแล้ว</option></> : <><option value="pending">รอตรวจสอบ</option><option value="confirmed">ยืนยันแล้ว</option><option value="arrived">มาถึงแล้ว</option><option value="cancelled">ยกเลิก</option><option value="declined">ปฏิเสธ</option><option value="no_show">ไม่มาตามนัด</option><option value="expired">หมดอายุ</option></>}
          </select></label>
          <label>โซน<select value={zoneFilter} onChange={(event) => { setZoneFilter(event.target.value); setLoading(true); }}><option value="">ทุกโซน</option>{reservationZones.map((zone) => <option key={zone.id} value={zone.id}>{zone.nameTh}</option>)}</select></label>
          <label>ค้นหารหัส / เวลา / จำนวน<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <span className="admin-synthetic-tag">{scope === "protected_actual" ? "ข้อมูลจริงที่ได้รับการป้องกัน" : "ข้อมูลสังเคราะห์"} · {date}</span>
        </div>
        {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดรายการ…</p> : <div className="admin-res-grid">
          <div className="admin-menu-list">
            <div className="admin-menu-list__head"><span>เวลา · รหัสอ้างอิง</span><span>สถานะ</span></div>
            {visible.length ? visible.filter((item) => !listStatus || item.status === listStatus).map((item) => <button key={item.id} type="button" className={`admin-menu-row${selectedId === item.id ? " is-selected" : ""}`} onClick={() => { setDetail(null); setSelectedId(item.id); }}>
              <span className="admin-menu-row__main"><b>{item.requestedTimeLocal} · {item.reference}</b><small>{item.partySize} คน · {item.zoneNameTh ?? "ยังไม่จัดโซน"}</small></span><span className={`admin-state admin-state--${item.status}`}>{statusLabel(item.status)}</span>
            </button>) : <p className="admin-empty-note">ไม่มีรายการที่ตรงกับตัวกรอง</p>}
          </div>
          <div className="admin-editor-panel admin-res-detail">
            {detail ? <>
              <div className="admin-editor-panel__head"><div><p className="admin-kicker">รายละเอียด · revision {detail.revision}</p><h2>{detail.reference}</h2></div><span className={`admin-state admin-state--${detail.status}`}>{statusLabel(detail.status)}</span></div>
              <dl><div><dt>วันและเวลา</dt><dd>{detail.businessDate} · {detail.requestedTimeLocal}</dd></div><div><dt>ผู้ติดต่อ</dt><dd>{detail.guestName}</dd></div><div><dt>ช่องทาง</dt><dd>{detail.contactType}: {detail.contactValue}</dd></div><div><dt>คำขอ</dt><dd>{detail.specialRequest || "ไม่มี"}</dd></div><div><dt>ที่นั่ง</dt><dd>{detail.zoneNameTh ?? "ยังไม่จัดโซน"}</dd></div></dl>
              {scope === "protected_actual" && canWrite && detail.status === "pending" && <div className="admin-form-actions"><label>โซนที่นั่ง<select value={zoneId} onChange={(event) => setZoneId(event.target.value)}><option value="">เลือกโซน</option>{actualZones.map((zone) => <option key={zone.id} value={zone.id}>{zone.nameTh}</option>)}</select></label><button type="button" disabled={busy || !zoneId} onClick={() => void changeStatus("confirm")}>ยืนยันและจัดสรรความจุ</button><button type="button" disabled={busy} onClick={() => void changeStatus("decline")}>ปฏิเสธ</button></div>}
              {scope !== "protected_actual" && canWrite && detail.status === "pending" && <div className="admin-form-actions"><label>โซนจำลอง<select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>{configuration?.zones.filter((zone) => zone.active).map((zone) => <option key={zone.id} value={zone.id}>{zone.nameTh} · {zone.capacity} คน</option>)}</select></label><button type="button" disabled={busy} onClick={() => void changeStatus("confirm")}>ยืนยันและจัดที่นั่ง</button><button type="button" disabled={busy} onClick={() => void changeStatus("decline")}>ปฏิเสธ</button><button type="button" disabled={busy} onClick={() => void changeStatus("cancel")}>ยกเลิกคำขอ</button></div>}
              {canWrite && detail.status === "confirmed" && <div className="admin-form-actions">
                <fieldset className="admin-arrival-tables"><legend>โต๊ะว่าง · {detail.zoneNameTh ?? "โซนที่จองไว้"}</legend>
                  {arrivalOptionsError ? <p role="alert">{arrivalOptionsError}</p> : currentArrivalOptions?.tables.length ? currentArrivalOptions.tables.map((table) => <label key={table.id}>
                    <input type="checkbox" checked={arrivalTableIds.includes(table.id)} onChange={(event) => setArrivalTableIds((ids) => event.target.checked ? [...ids, table.id] : ids.filter((id) => id !== table.id))} />
                    {table.displayId} · {table.capacity} ที่นั่ง
                  </label>) : <p>{currentArrivalOptions ? "ไม่มีโต๊ะว่างในโซนที่จอง" : "กำลังโหลดโต๊ะว่าง…"}</p>}
                  {currentArrivalOptions && <p aria-live="polite">เลือก {selectedArrivalTables.length} โต๊ะ · {arrivalCapacity}/{currentArrivalOptions.partySize} ที่นั่ง{!arrivalCompatible && selectedArrivalTables.length > 1 ? " · โต๊ะที่เลือกยังเข้ากันไม่ได้" : ""}</p>}
                </fieldset>
                <button type="button" disabled={busy || !canSeatArrival} onClick={() => void changeStatus("arrived")}>บันทึกแขกมาถึงและจัดโต๊ะ</button>
                {scope !== "protected_actual" && <><button type="button" disabled={busy} onClick={() => void changeStatus("cancel")}>ยกเลิก</button>
                <button type="button" disabled={busy} onClick={() => void changeStatus("no_show")}>ไม่มาตามนัด</button></>}
              </div>}
            </> : <div className="admin-empty-note">เลือกคำขอเพื่อดูข้อมูลติดต่อ รายละเอียด และจัดการสถานะ</div>}
          </div>
        </div>}
      </>}
    </section>
  );
}

function NotificationPanel({ session }: { session: AdminSession }) {
  const [queue, setQueue] = useState<NotificationQueue | null>(null);
  const [rmsQueue, setRmsQueue] = useState<RmsNotificationQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [rmsLoading, setRmsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rmsBusyId, setRmsBusyId] = useState("");
  const [error, setError] = useState("");
  const [rmsError, setRmsError] = useState("");
  const [notice, setNotice] = useState("");
  const [rmsNotice, setRmsNotice] = useState("");
  const canProcess = session.capabilities.includes("notifications:write") || session.capabilities.includes("*");
  const canManageRms = (session.user.role === "owner" || session.user.role === "manager")
    && (session.capabilities.includes("rms:notifications:manage") || session.capabilities.includes("*"));
  useEffect(() => {
    let active = true;
    void getNotificationQueue().then((result) => { if (active) { setQueue(result); setError(""); setLoading(false); } })
      .catch(() => { if (active) { setError("โหลดคิวสังเคราะห์ไม่ได้"); setLoading(false); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!canManageRms) return;
    let active = true;
    void getRmsNotificationQueue().then((result) => {
      if (active) { setRmsQueue(result); setRmsError(""); setRmsLoading(false); }
    }).catch(() => {
      if (active) { setRmsError("โหลดคิวการชำระเงินสังเคราะห์ไม่ได้"); setRmsLoading(false); }
    });
    return () => { active = false; };
  }, [canManageRms]);
  async function refresh() {
    setLoading(true); setError("");
    try { setQueue(await getNotificationQueue()); }
    catch { setError("โหลดคิวสังเคราะห์ไม่ได้"); }
    finally { setLoading(false); }
  }
  async function process(outcome: "delivered" | "transient_failure") {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await processSyntheticNotifications(session.csrfToken, outcome);
      setNotice(`ประมวลผล ${result.processed} รายการ · สำเร็จ ${result.delivered} · รอลองใหม่ ${result.retry} · ล้มเหลว ${result.failed}`);
      await refresh();
    } catch { setError("ประมวลผลไม่ได้ กรุณาตรวจสิทธิ์และลองใหม่"); }
    finally { setBusy(false); }
  }
  async function retry(item: NotificationQueue["items"][number]) {
    setBusy(true); setError(""); setNotice("");
    try {
      await retrySyntheticNotification(item.id, item.attempts, session.csrfToken);
      setNotice("กำหนดการลองส่งสังเคราะห์ใหม่แล้ว");
      await refresh();
    } catch { setError("ลองใหม่ไม่ได้ รายการอาจเปลี่ยนหรือถึงจำนวนครั้งสูงสุดแล้ว"); }
    finally { setBusy(false); }
  }
  async function sendEmail(item: NotificationQueue["items"][number]) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await sendReservationEmail(item.id, session.csrfToken);
      setNotice(result.providerRequestId
        ? `Resend accepted the reservation email request (${result.providerRequestId}). Delivery is unconfirmed.`
        : "Resend accepted the reservation email request. Delivery is unconfirmed.");
      await refresh();
    } catch { setError("ส่งอีเมลไม่สำเร็จ รายการอาจเปลี่ยนหรือถึงจำนวนครั้งสูงสุดแล้ว"); }
    finally { setBusy(false); }
  }
  async function refreshRms() {
    setRmsLoading(true); setRmsError("");
    try { setRmsQueue(await getRmsNotificationQueue()); }
    catch { setRmsError("โหลดคิวการชำระเงินสังเคราะห์ไม่ได้"); }
    finally { setRmsLoading(false); }
  }
  async function processRms(item: RmsNotificationQueue["items"][number], outcome: "delivered" | "transient_failure") {
    setRmsBusyId(item.id); setRmsError(""); setRmsNotice("");
    try {
      await processRmsNotification(item.id, item.revision, outcome, session.csrfToken, crypto.randomUUID());
      setRmsNotice(outcome === "delivered" ? "บันทึกผลส่งสังเคราะห์แล้ว" : "บันทึกผลขัดข้องสังเคราะห์แล้ว");
      await refreshRms();
    } catch { setRmsError("ประมวลผลคิวไม่ได้ รายการอาจเปลี่ยนหรือถึงจำนวนครั้งสูงสุดแล้ว"); }
    finally { setRmsBusyId(""); }
  }
  async function deliverRms(item: RmsNotificationQueue["items"][number]) {
    setRmsBusyId(item.id); setRmsError(""); setRmsNotice("");
    try {
      await deliverRmsNotification(item.id, item.revision, session.csrfToken, crypto.randomUUID());
      setRmsNotice("LINE รับคำขอแล้ว · ยังไม่มีการยืนยันว่าข้อความถึงผู้รับ");
      await refreshRms();
    } catch { setRmsError("ส่งคำขอ LINE ไม่สำเร็จ รายการอาจเปลี่ยนหรือถึงจำนวนครั้งสูงสุดแล้ว"); }
    finally { setRmsBusyId(""); }
  }
  return <>
  <section className="admin-notification-panel" aria-labelledby="admin-notifications-title">
    <header><div><p className="admin-kicker">ช่องทางจำลองในเครื่อง</p><h2 id="admin-notifications-title">คิวการแจ้งเตือน</h2></div><button type="button" className="admin-secondary-button" onClick={() => void refresh()} disabled={loading}>โหลดใหม่</button></header>
    <p className="admin-form-warning">แสดงเฉพาะข้อมูลสังเคราะห์ · อีเมล Resend เปิดได้เฉพาะในเครื่องด้วยการตั้งค่า environment · Resend รับคำขอแล้วไม่ได้ยืนยันว่าผู้รับได้รับอีเมล · การแจ้งเตือนไม่เปลี่ยนสถานะการสำรองที่นั่ง</p>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดคิว…</p> : queue && <>
      <div className="admin-notification-totals"><span>รอดำเนินการ <b>{queue.totals.pending}</b></span><span>กำลังทำงาน <b>{queue.totals.sending}</b></span><span>รอลองใหม่ <b>{queue.totals.retry}</b></span><span>ล้มเหลว <b>{queue.totals.failed}</b></span><span>สังเคราะห์สำเร็จ <b>{queue.totals.delivered}</b></span><span>อีเมลรอส่ง <b>{queue.totals.emailPending + queue.totals.emailRetry}</b></span><span>ผู้ให้บริการรับคำขอ <b>{queue.totals.providerAccepted}</b></span></div>
      {canProcess && <div className="admin-form-actions"><button type="button" className="admin-primary-button" disabled={busy || (!queue.totals.pending && !queue.totals.retry)} onClick={() => void process("delivered")}>ประมวลผลตัวอย่าง</button><button type="button" className="admin-secondary-button" disabled={busy || (!queue.totals.pending && !queue.totals.retry)} onClick={() => void process("transient_failure")}>จำลองการขัดข้องชั่วคราว</button></div>}
      <div className="admin-notification-list">{queue.items.map((item) => <article key={item.id}><div><strong>{item.reference} · {item.eventType}</strong><small>{item.state === "accepted" ? `Resend accepted · delivery unconfirmed${item.providerRequestId ? ` · ${item.providerRequestId}` : ""}` : `${item.state} · ${item.channel} · attempts ${item.attempts}${item.errorCode ? ` · ${item.errorCode}` : ""}`}</small></div>{canProcess && item.channel === "synthetic" && ["retry", "failed"].includes(item.state) && item.attempts < 4 && <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => void retry(item)}>กำหนดลองใหม่</button>}{canProcess && queue.emailDeliveryEnabled && item.channel === "email" && ["pending", "retry"].includes(item.state) && item.attempts < 4 && (!item.nextAttemptAt || item.nextAttemptAt <= new Date().toISOString()) && <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void sendEmail(item)}>ส่งอีเมลยืนยันสังเคราะห์</button>}</article>)}{!queue.items.length && <p className="admin-empty-note">ยังไม่มีการแจ้งเตือนสังเคราะห์</p>}</div>
    </>}
  </section>
  {canManageRms && <section className="admin-notification-panel" aria-labelledby="admin-rms-notifications-title">
    <header><div><p className="admin-kicker">LINE · SYNTHETIC OUTBOX</p><h2 id="admin-rms-notifications-title">คิวแจ้งเตือนการชำระเงิน</h2></div><button type="button" className="admin-secondary-button" onClick={() => void refreshRms()} disabled={rmsLoading}>โหลดใหม่</button></header>
    <p className="admin-form-warning">แสดงเฉพาะเลขอ้างอิงบิลและสถานะ · {rmsQueue?.externalDeliveryEnabled ? "ผลรับคำขอจาก LINE ไม่ยืนยันว่าข้อความถึงผู้รับ" : "การส่ง LINE จริงปิดอยู่"} · การแจ้งเตือนไม่เปลี่ยนสถานะการชำระเงิน</p>
    {rmsError && <p className="admin-alert" role="alert">{rmsError}</p>}
    {rmsNotice && <p className="admin-success" role="status">{rmsNotice}</p>}
    {rmsLoading ? <p className="admin-inline-loading" role="status">กำลังโหลดคิวการชำระเงิน…</p> : rmsQueue && <div className="admin-notification-list admin-rms-notification-list">
      {rmsQueue.items.map((item) => <article key={item.id} data-rms-notification-id={item.id}>
        <div><strong>{item.billReference} · {item.eventType}</strong><small>{item.state === "accepted" ? "LINE รับคำขอแล้ว · ยังไม่ยืนยันการส่งถึงผู้รับ" : item.state} · attempts {item.attempts}/{item.maxAttempts}{item.errorCode ? ` · ${item.errorCode}` : ""}</small></div>
        {canManageRms && ["pending", "retry"].includes(item.state) && item.attempts < item.maxAttempts
          && (!item.nextAttemptAt || item.nextAttemptAt <= new Date().toISOString()) && <div className="admin-form-actions">
          {rmsQueue.externalDeliveryEnabled && (item.deliveryMode === null || item.deliveryMode === "provider")
            ? <button type="button" className="admin-primary-button" disabled={Boolean(rmsBusyId)} onClick={() => void deliverRms(item)}>ส่ง LINE</button>
            : !rmsQueue.externalDeliveryEnabled && (item.deliveryMode === null || item.deliveryMode === "synthetic") && <>
              <button type="button" className="admin-primary-button" disabled={Boolean(rmsBusyId)} onClick={() => void processRms(item, "delivered")}>จำลองส่งสำเร็จ</button>
              <button type="button" className="admin-secondary-button" disabled={Boolean(rmsBusyId)} onClick={() => void processRms(item, "transient_failure")}>จำลองขัดข้องชั่วคราว</button>
            </>}
        </div>}
      </article>)}
      {!rmsQueue.items.length && <p className="admin-empty-note">ยังไม่มีแจ้งเตือนการชำระเงิน</p>}
    </div>}
  </section>}
  </>;
}

function ReservationSettingsPanel({ configuration, canConfigure, busy, session, onSaveZone, onSaveWindow, onAddWindow, onAddBlackout, onToggleBlackout, onSavePolicy, onTransition }: {
  configuration: Configuration | null;
  canConfigure: boolean;
  busy: boolean;
  session: AdminSession;
  onSaveZone: (event: FormEvent<HTMLFormElement>, zone: Configuration["zones"][number]) => Promise<void>;
  onSaveWindow: (event: FormEvent<HTMLFormElement>, window: Configuration["serviceWindows"][number]) => Promise<void>;
  onAddWindow: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onAddBlackout: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onToggleBlackout: (blackout: Configuration["blackouts"][number]) => Promise<void>;
  onSavePolicy: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onTransition: (action: "approve" | "publish") => Promise<void>;
}) {
  if (!configuration) return <p className="admin-inline-loading" role="status">กำลังโหลดการตั้งค่าจำลอง…</p>;
  return <div className="admin-res-settings">
    <div className="admin-panel admin-res-panel"><header><p className="admin-kicker">ZONES · SYNTHETIC</p><h2>โซนและความจุ</h2><p>ความจุหมายถึงจำนวนผู้เข้าร่วมที่ระบบกันไว้ในช่วงเวลาที่ทับซ้อนกัน</p></header>
      {configuration.zones.map((zone) => <form key={`${zone.id}-${zone.revision}`} className="admin-res-zone" onSubmit={(event) => void onSaveZone(event, zone)}>
        <label>ชื่อภาษาไทย<input name="nameTh" defaultValue={zone.nameTh} maxLength={100} required /></label><label>ชื่อภาษาอังกฤษ<input name="nameEn" defaultValue={zone.nameEn} maxLength={100} required /></label><label>ความจุ<input name="capacity" type="number" min="1" max="100" defaultValue={zone.capacity} required /></label><label className="admin-res-check"><input name="active" type="checkbox" defaultChecked={zone.active} />เปิดใช้ในข้อมูลจำลอง</label>
        <button type="submit" disabled={busy || !canConfigure}>บันทึก revision {zone.revision}</button>
      </form>)}
    </div>
    <div className="admin-panel admin-res-panel"><header><p className="admin-kicker">SERVICE WINDOWS · SYNTHETIC</p><h2>ช่วงเวลาให้บริการ</h2><p>ปรับข้อมูลจำลองเท่านั้น · รายการที่ยืนยันแล้วจะป้องกันการปิดช่วงเวลาที่รองรับ</p></header>
      <form className="admin-res-schedule-form" onSubmit={(event) => void onAddWindow(event)}>
        <label>วัน<select name="weekday" defaultValue="1">{Array.from({ length: 7 }, (_, weekday) => <option key={weekday} value={weekday}>{weekdayName(weekday)}</option>)}</select></label>
        <label>โซน<select name="zoneId" defaultValue=""><option value="">ทุกโซน</option>{configuration.zones.filter((zone) => zone.active).map((zone) => <option key={zone.id} value={zone.id}>{zone.nameTh}</option>)}</select></label>
        <label>เริ่ม<input name="startsAtLocal" type="time" defaultValue="10:00" required /></label>
        <label>สิ้นสุด<input name="endsAtLocal" type="time" defaultValue="19:00" required /></label>
        <label>ระยะเวลาจอง (นาที)<input name="durationMinutes" type="number" min="15" max="1440" step="15" defaultValue="120" required /></label>
        <label className="admin-res-check"><input name="active" type="checkbox" defaultChecked />ใช้งาน</label>
        <button type="submit" disabled={busy || !canConfigure}>เพิ่มช่วงเวลาจำลอง</button>
      </form>
      <div className="admin-res-schedule-list">{configuration.serviceWindows.map((window) => <form key={`${window.id}-${window.revision}`} className="admin-res-schedule-form" onSubmit={(event) => void onSaveWindow(event, window)}>
        <label>วัน<select name="weekday" defaultValue={window.weekday}>{Array.from({ length: 7 }, (_, weekday) => <option key={weekday} value={weekday}>{weekdayName(weekday)}</option>)}</select></label>
        <label>โซน<select name="zoneId" defaultValue={window.zoneId ?? ""}><option value="">ทุกโซน</option>{configuration.zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.nameTh}</option>)}</select></label>
        <label>เริ่ม<input name="startsAtLocal" type="time" defaultValue={window.startsAtLocal} required /></label>
        <label>สิ้นสุด<input name="endsAtLocal" type="time" defaultValue={window.endsAtLocal} required /></label>
        <label>ระยะเวลา (นาที)<input name="durationMinutes" type="number" min="15" max="1440" step="15" defaultValue={window.durationMinutes} required /></label>
        <label className="admin-res-check"><input name="active" type="checkbox" defaultChecked={window.active} />{window.active ? "ใช้งาน" : "ปิดใช้งาน"}</label>
        <button type="submit" disabled={busy || !canConfigure}>บันทึก revision {window.revision}</button>
      </form>)}</div>
    </div>
    <div className="admin-panel admin-res-panel"><header><p className="admin-kicker">SERVICE CLOSURES · SYNTHETIC</p><h2>วันปิดบริการ</h2><p>ใช้ข้อมูลวันที่จำลองเท่านั้น · การปิดจะถูกปฏิเสธหากมีการจัดที่นั่งที่ยืนยันแล้ว</p></header>
      <form className="admin-res-schedule-form" onSubmit={(event) => void onAddBlackout(event)}>
        <label>วันที่<input name="businessDate" type="date" required /></label>
        <label>โซน<select name="zoneId" defaultValue=""><option value="">ทั้งร้าน</option>{configuration.zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.nameTh}</option>)}</select></label>
        <label>เหตุผล<select name="reasonCode"><option value="maintenance">บำรุงรักษา</option><option value="private_event">กิจกรรมส่วนตัว</option><option value="weather">สภาพอากาศ</option><option value="other">อื่น ๆ</option></select></label>
        <button type="submit" disabled={busy || !canConfigure}>เพิ่มวันปิดจำลอง</button>
      </form>
      <ul className="admin-res-window-list">{configuration.blackouts.map((blackout) => <li key={`${blackout.id}-${blackout.revision}`}><span><b>{blackout.businessDate}</b> · {blackout.zoneId ?? "ทั้งร้าน"} · {blackout.reasonCode}</span><button type="button" disabled={busy || !canConfigure} onClick={() => void onToggleBlackout(blackout)}>{blackout.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}</button></li>)}</ul>
      {!configuration.blackouts.length && <p className="admin-empty-note">ยังไม่มีวันปิดจำลอง</p>}
    </div>
    <div className="admin-panel admin-res-panel"><header><p className="admin-kicker">POLICY REVISION · {configuration.latestPolicyState.toUpperCase()}</p><h2>นโยบายตัวอย่าง</h2><p>ปรับร่างในฐานข้อมูลท้องถิ่นเท่านั้น · published revision {configuration.currentPolicyRevision}</p></header>
      <form key={configuration.latestPolicyRevision} className="admin-res-policy" onSubmit={(event) => void onSavePolicy(event)}>
        <label className="admin-res-check"><input name="enabled" type="checkbox" defaultChecked={configuration.latestPolicy.enabled} />เปิดรับคำขอจำลองในเครื่อง</label>
        <label>เวลาขั้นต่ำล่วงหน้า (นาที)<input name="minLeadMinutes" type="number" min="0" max="10080" defaultValue={configuration.latestPolicy.minLeadMinutes} required /></label>
        <label>ปิดรับการยกเลิกก่อนเวลาจอง (นาที)<input name="cancellationDeadlineMinutes" type="number" min="0" max="10080" defaultValue={configuration.latestPolicy.cancellationDeadlineMinutes} required /></label>
        <label>วันที่จองล่วงหน้าสูงสุด<input name="maxAdvanceDays" type="number" min="1" max="365" defaultValue={configuration.latestPolicy.maxAdvanceDays} required /></label>
        <div className="admin-form-grid"><label>จำนวนขั้นต่ำ<input name="minPartySize" type="number" min="1" max="30" defaultValue={configuration.latestPolicy.minPartySize} required /></label><label>จำนวนสูงสุด<input name="maxPartySize" type="number" min="1" max="30" defaultValue={configuration.latestPolicy.maxPartySize} required /></label></div>
        <label>ระยะเวลาที่กันโซน (นาที)<input name="defaultDurationMinutes" type="number" min="15" max="1440" step="15" defaultValue={configuration.latestPolicy.defaultDurationMinutes} required /></label>
        <p className="admin-form-warning">ค่าทั้งหมดเป็นข้อมูลสังเคราะห์ ห้ามนำไปใช้แทนเวลาหรือข้อกำหนดจริงของร้าน</p>
        <button type="submit" disabled={busy || !canConfigure}>บันทึกร่าง revision ถัดไป</button>
      </form>
      <div className="admin-form-actions">
        <button type="button" disabled={busy || !canConfigure || configuration.latestPolicyState !== "draft"} onClick={() => void onTransition("approve")}>อนุมัติร่าง</button>
        <button type="button" disabled={busy || session.user.role !== "owner" || configuration.latestPolicyState !== "approved"} onClick={() => void onTransition("publish")}>เผยแพร่ในเครื่อง (Owner)</button>
      </div>
    </div>
  </div>;
}

function bangkokDate(days: number) {
  const date = new Date(Date.now() + days * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function weekDates(selected: string) {
  const selectedDate = new Date(`${selected}T12:00:00+07:00`);
  const weekday = selectedDate.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = selectedDate.getTime() + mondayOffset * 86400000;
  return Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(monday + index * 86400000)));
}

function weekdayName(weekday: number) {
  return new Intl.DateTimeFormat("th-TH", { weekday: "long", timeZone: "Asia/Bangkok" }).format(new Date(Date.UTC(2026, 10, 29 + weekday, 12)));
}

function statusLabel(status: string) {
  return ({ pending: "รอตรวจสอบ", confirmed: "ยืนยันแล้ว", declined: "ปฏิเสธ", cancelled: "ยกเลิก", expired: "หมดอายุ", arrived: "มาถึงแล้ว", no_show: "ไม่มาตามนัด" })[status] ?? status;
}

function ReservationPageHeading({ eyebrow, title, note }: { eyebrow: string; title: string; note: string }) {
  return <header className="admin-page-heading"><p className="admin-kicker">{eyebrow}</p><h1>{title}</h1><p>{note}</p></header>;
}
