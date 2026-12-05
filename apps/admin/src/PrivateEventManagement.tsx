import { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminSession, PrivateEvent, PrivateEventCoordinator, PrivateEventDeposit, PrivateEventDepositPolicyInput } from "../../../packages/contracts/src";
import { getAdminMenu } from "../../../src/client/admin-api";
import { applyPrivateEventDeposit } from "../../../src/client/billing-api";
import {
  approvePrivateEventPreorders,
  createPrivateEventDeposit,
  convertPrivateEventPreorders,
  createPrivateEventDepositPolicyDraft,
  createPrivateEvent,
  assignPrivateEventCoordinator,
  draftPrivateEventPreorders,
  getPrivateEventPreorders,
  getPrivateEventDeposits,
  getPrivateEventDepositPolicy,
  getPrivateEvents,
  getPrivateEventCoordinators,
  transitionPrivateEventDepositPolicy,
  verifyPrivateEventDepositPolicy,
  verifyPrivateEventDeposit,
  rejectPrivateEventDeposit,
} from "../../../src/client/private-events-api";
import { getStaffReservations } from "../../../src/client/staff-reservation-api";

type Reservation = Awaited<ReturnType<typeof getStaffReservations>>["items"][number];
type MenuItem = Awaited<ReturnType<typeof getAdminMenu>>["items"][number];
type PreorderData = Awaited<ReturnType<typeof getPrivateEventPreorders>>;
type DepositPolicyData = Awaited<ReturnType<typeof getPrivateEventDepositPolicy>>;
type DepositData = Awaited<ReturnType<typeof getPrivateEventDeposits>>;
type PreorderDraftLine = { itemId: string; locale: "th-TH" | "en"; quantity: number; specialInstructions: string; takeaway: boolean };

export function PrivateEventManagement({ session }: { session: AdminSession }) {
  const authorized = (session.user.role === "owner" || session.user.role === "manager")
    && (session.capabilities.includes("*") || session.capabilities.includes("reservations:read"));
  const canWrite = authorized && (session.capabilities.includes("*") || session.capabilities.includes("reservations:write"));
  const canManageDepositPolicy = session.user.role === "owner" && canWrite;
  const canVerifyDeposit = session.user.role === "manager" && (session.capabilities.includes("payments:verify") || session.capabilities.includes("*"));
  const [date, setDate] = useState(bangkokDate());
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [events, setEvents] = useState<PrivateEvent[]>([]);
  const [coordinators, setCoordinators] = useState<PrivateEventCoordinator[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [selectedReservationId, setSelectedReservationId] = useState("");
  const [eventLabel, setEventLabel] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [coordinatorSelection, setCoordinatorSelection] = useState("");
  const [preorders, setPreorders] = useState<PreorderData | null>(null);
  const [depositPolicy, setDepositPolicy] = useState<DepositPolicyData | null>(null);
  const [deposits, setDeposits] = useState<DepositData | null>(null);
  const [depositMethod, setDepositMethod] = useState<"cash" | "bank_transfer">("cash");
  const [policyMode, setPolicyMode] = useState<"no_deposit" | "fixed">("no_deposit");
  const [policyAmountSatang, setPolicyAmountSatang] = useState("");
  const [lines, setLines] = useState<PreorderDraftLine[]>([blankLine()]);
  const [loading, setLoading] = useState(true);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedReservation = reservations.find((reservation) => reservation.id === selectedReservationId);
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null;
  const currentPreorders = preorders?.event.id === selectedEventId ? preorders : null;
  const availableMenu = useMemo(() => menu.filter((item) => item.state === "published" && item.publishedRevision !== null && item.available && !item.soldOut), [menu]);
  const lineItemsValid = lines.length > 0 && lines.every((line) => line.itemId && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 20)
    && new Set(lines.map((line) => line.itemId)).size === lines.length;

  const reloadEvents = useCallback(async () => {
    const result = await getPrivateEvents();
    setEvents(result.events);
  }, []);

  const applyDepositPolicy = useCallback((result: DepositPolicyData) => {
    setDepositPolicy(result);
    setPolicyMode(result.latest?.policy.mode ?? "no_deposit");
    setPolicyAmountSatang(result.latest?.policy.mode === "fixed" ? String(result.latest.policy.amountSatang) : "");
  }, []);

  const reloadDepositPolicy = useCallback(async () => {
    applyDepositPolicy(await getPrivateEventDepositPolicy());
  }, [applyDepositPolicy]);

  useEffect(() => {
    let active = true;
    void Promise.all([getPrivateEvents(), getAdminMenu(), getPrivateEventDepositPolicy(), getPrivateEventCoordinators()]).then(([eventResult, menuResult, policyResult, coordinatorResult]) => {
      if (!active) return;
      setEvents(eventResult.events);
      setCoordinators(coordinatorResult.coordinators);
      setMenu(menuResult.items);
      applyDepositPolicy(policyResult);
      setError("");
    }).catch(() => {
      if (active) setError("โหลดรายการงานเลี้ยงหรือเมนูที่เผยแพร่ไม่ได้");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applyDepositPolicy]);

  useEffect(() => {
    let active = true;
    void getStaffReservations(date, "confirmed").then((result) => {
      if (!active) return;
      const allocated = result.items.filter((reservation) => reservation.status === "confirmed" && reservation.zoneId !== null);
      setReservations(allocated);
      setSelectedReservationId((current) => allocated.some((reservation) => reservation.id === current) ? current : allocated[0]?.id ?? "");
    }).catch(() => { if (active) setError("โหลดรายการยืนยันที่จัดโซนแล้วไม่ได้"); })
      .finally(() => { if (active) setReservationsLoading(false); });
    return () => { active = false; };
  }, [date]);

  useEffect(() => {
    if (!selectedEventId) return;
    let active = true;
    void Promise.all([getPrivateEventPreorders(selectedEventId), getPrivateEventDeposits(selectedEventId)]).then(([result, depositResult]) => {
      if (!active) return;
      setPreorders(result);
      setDeposits(depositResult);
      setLines(result.items.length ? result.items.map((item) => ({
        itemId: item.itemId,
        locale: item.locale,
        quantity: item.quantity,
        specialInstructions: item.specialInstructions,
        takeaway: item.takeaway,
      })) : [blankLine()]);
      setEvents((current) => current.map((event) => event.id === result.event.id ? result.event : event));
      setError("");
    }).catch(() => { if (active) setError("โหลดรายละเอียด รายการสั่งล่วงหน้า หรือมัดจำไม่ได้"); });
    return () => { active = false; };
  }, [selectedEventId]);

  async function createEvent() {
    if (!selectedReservation || !eventLabel.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await createPrivateEvent({
        reservationId: selectedReservation.id,
        expectedReservationRevision: selectedReservation.revision,
        eventLabel: eventLabel.trim(),
      }, session);
      await reloadEvents();
      setSelectedEventId(created.id);
      setCoordinatorSelection(created.coordinatorUserId ?? "");
      setEventLabel("");
      setNotice(created.depositPolicyRevision === null ? "สร้างงานแล้ว · ยังไม่มีนโยบายมัดจำที่อนุมัติ" : `สร้างงานพร้อมนโยบายมัดจำ revision ${created.depositPolicyRevision}`);
    } catch (reason) {
      setError(errorMessage(reason, "สร้างรายการไม่ได้ รายการสำรองที่นั่งอาจเปลี่ยนหรือถูกใช้แล้ว"));
    } finally { setBusy(false); }
  }

  async function saveCoordinator() {
    if (!selectedEvent || !canWrite) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const updated = await assignPrivateEventCoordinator(selectedEvent.id, {
        expectedRevision: selectedEvent.revision,
        coordinatorUserId: coordinatorSelection || null,
      }, session);
      setEvents((current) => current.map((event) => event.id === updated.id ? updated : event));
      setPreorders((current) => current?.event.id === updated.id ? { ...current, event: updated } : current);
      setCoordinatorSelection(updated.coordinatorUserId ?? "");
      setNotice(updated.coordinatorDisplayName ? `มอบหมายผู้ประสานงาน ${updated.coordinatorDisplayName} แล้ว` : "ยกเลิกผู้ประสานงานแล้ว");
    } catch (reason) {
      setError(errorMessage(reason, "บันทึกผู้ประสานงานไม่ได้ กรุณาโหลดรายการงานล่าสุดก่อนลองอีกครั้ง"));
    } finally { setBusy(false); }
  }

  async function savePreorders() {
    if (!currentPreorders || !lineItemsValid) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await draftPrivateEventPreorders(currentPreorders.event.id, {
        expectedRevision: currentPreorders.event.revision,
        items: lines.map((line) => ({ ...line, specialInstructions: line.specialInstructions.trim() })),
      }, session);
      setPreorders(result);
      setEvents((current) => current.map((event) => event.id === result.event.id ? result.event : event));
      setNotice("บันทึกร่างรายการสั่งล่วงหน้าแล้ว · ยังไม่สร้างรายการอาหารหรือยอดเงิน");
    } catch (reason) {
      setError(errorMessage(reason, "บันทึกร่างไม่ได้ กรุณาโหลดรายละเอียดล่าสุดก่อนลองอีกครั้ง"));
    } finally { setBusy(false); }
  }

  async function approvePreorders() {
    if (!currentPreorders || currentPreorders.items.length === 0) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await approvePrivateEventPreorders(currentPreorders.event.id, currentPreorders.event.revision, session);
      setPreorders(result);
      setEvents((current) => current.map((event) => event.id === result.event.id ? result.event : event));
      setNotice("อนุมัติรายการสั่งล่วงหน้าแล้ว · ระบบยังไม่สร้างออร์เดอร์หรือเรียกเก็บเงิน");
    } catch (reason) {
      setError(errorMessage(reason, "อนุมัติไม่ได้ รายการอาจเปลี่ยนสถานะแล้ว"));
    } finally { setBusy(false); }
  }

  async function convertPreorders(acceptCurrentMenu = false) {
    if (!currentPreorders) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await convertPrivateEventPreorders(currentPreorders.event.id, {
        expectedRevision: currentPreorders.event.revision, acceptCurrentMenu,
      }, session);
      setPreorders(result);
      setEvents((current) => current.map((event) => event.id === result.event.id ? result.event : event));
      setNotice(result.event.preorderStatus === "converted"
        ? "รายการสั่งล่วงหน้าผ่านการตรวจสอบและส่งเข้าคิวเตรียมแล้ว · ยอดเรียกเก็บจะเกิดเมื่อพนักงานขอใบเสร็จ"
        : "เมนูเปลี่ยนหลังอนุมัติ · ต้องตรวจสอบเมนูปัจจุบันก่อนแปลงรายการ");
    } catch (reason) {
      setError(errorMessage(reason, "แปลงรายการไม่ได้ กรุณาโหลดรายละเอียดและเมนูปัจจุบัน"));
    } finally { setBusy(false); }
  }

  async function saveDepositPolicy() {
    if (!depositPolicy || !canManageDepositPolicy) return;
    const amountSatang = policyMode === "fixed" ? Number(policyAmountSatang) : null;
    if (policyMode === "fixed" && (!Number.isSafeInteger(amountSatang) || amountSatang! <= 0)) {
      setError("กรอกจำนวนมัดจำเป็นจำนวนสตางค์เต็มบวก"); return;
    }
    const policy: PrivateEventDepositPolicyInput = policyMode === "fixed"
      ? { mode: "fixed", amountSatang: amountSatang! }
      : { mode: "no_deposit" };
    setBusy(true); setError(""); setNotice("");
    try {
      await createPrivateEventDepositPolicyDraft({ expectedRevision: depositPolicy.latestRevision, policy }, session);
      await reloadDepositPolicy();
      setNotice("บันทึกร่างนโยบายมัดจำแล้ว · ต้องตรวจทาน อนุมัติ และเผยแพร่ก่อนสร้างงานใหม่");
    } catch (reason) { setError(errorMessage(reason, "บันทึกร่างนโยบายไม่ได้ กรุณาโหลด revision ล่าสุด")); }
    finally { setBusy(false); }
  }

  async function runDepositPolicyAction(action: "verify" | "approve" | "publish") {
    const revision = depositPolicy?.latest?.revision;
    if (!revision || !canManageDepositPolicy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (action === "verify") await verifyPrivateEventDepositPolicy(revision, session);
      else await transitionPrivateEventDepositPolicy(revision, action, session);
      await reloadDepositPolicy();
      setNotice(action === "verify" ? "ตรวจทาน revision นโยบายแล้ว" : action === "approve" ? "อนุมัตินโยบายแล้ว" : "เผยแพร่นโยบายแล้ว · งานใหม่จะบันทึก revision นี้");
    } catch (reason) { setError(errorMessage(reason, "เปลี่ยนนโยบายไม่ได้ กรุณาโหลด revision ล่าสุด")); }
    finally { setBusy(false); }
  }

  async function createDeposit() {
    if (!selectedEvent || !canWrite || selectedEvent.depositPolicy.mode !== "fixed") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await createPrivateEventDeposit(selectedEvent.id, { method: depositMethod,
        transactionReference: depositMethod === "bank_transfer" ? window.prompt("เลขอ้างอิงการโอน")?.trim() || null : null }, session, crypto.randomUUID());
      const latest = await getPrivateEventDeposits(selectedEvent.id);
      setDeposits(latest);
      setNotice(result.created ? `บันทึกคำขอมัดจำ ${result.deposit.amountSatang.toLocaleString("th-TH")} สตางค์แล้ว · รอผู้จัดการตรวจยืนยัน` : "โหลดคำขอมัดจำเดิมแล้ว");
    } catch (reason) { setError(errorMessage(reason, "บันทึกคำขอมัดจำไม่ได้")); }
    finally { setBusy(false); }
  }

  async function verifyDeposit(deposit: PrivateEventDeposit) {
    if (!canVerifyDeposit) return;
    const received = deposit.method === "bank_transfer" ? deposit.amountSatang
      : Number(window.prompt("จำนวนเงินสดที่รับจริง (สตางค์)", String(deposit.amountSatang)) ?? "");
    if (!Number.isSafeInteger(received) || received < deposit.amountSatang) { setError("จำนวนที่รับจริงต้องเป็นจำนวนสตางค์และไม่น้อยกว่ายอดมัดจำ"); return; }
    if (!window.confirm(`ยืนยันว่าได้รับมัดจำ ${deposit.amountSatang.toLocaleString("th-TH")} สตางค์แล้วหรือไม่?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await verifyPrivateEventDeposit(deposit.privateEventId, deposit.id, { expectedRevision: deposit.revision, receivedAmountSatang: received }, session);
      setDeposits(await getPrivateEventDeposits(deposit.privateEventId));
      setNotice("ยืนยันมัดจำเป็นยอดพักไว้แล้ว · ยังไม่ใช่รายรับจากบิล");
    } catch (reason) { setError(errorMessage(reason, "ยืนยันมัดจำไม่ได้")); }
    finally { setBusy(false); }
  }

  async function rejectDeposit(deposit: PrivateEventDeposit) {
    if (!canVerifyDeposit) return;
    const reason = window.prompt("เหตุผลที่ปฏิเสธมัดจำ")?.trim();
    if (!reason) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await rejectPrivateEventDeposit(deposit.privateEventId, deposit.id, { expectedRevision: deposit.revision, reason }, session);
      setDeposits(await getPrivateEventDeposits(deposit.privateEventId));
      setNotice("ปฏิเสธคำขอมัดจำและบันทึกเหตุผลแล้ว");
    } catch (reason) { setError(errorMessage(reason, "ปฏิเสธมัดจำไม่ได้")); }
    finally { setBusy(false); }
  }

  async function applyDeposit(deposit: PrivateEventDeposit) {
    if (!canVerifyDeposit) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await applyPrivateEventDeposit(deposit.privateEventId, deposit.id, session.csrfToken);
      setNotice(result.status === "pending" ? "จัดสรรมัดจำเข้ากับส่วนงานเลี้ยงของบิลสุดท้ายแล้ว · โปรดยืนยันการจัดสรรที่หน้าบิล" : "มัดจำถูกจัดสรรให้บิลสุดท้ายแล้ว");
    } catch (reason) { setError(errorMessage(reason, "จัดสรรมัดจำเข้าบิลไม่ได้ · ต้องแบ่งส่วนงานเลี้ยงและรายการทั่วไปก่อน")); }
    finally { setBusy(false); }
  }

  if (!authorized) return <p className="admin-alert" role="alert">ไม่มีสิทธิ์ดูรายละเอียดงานเลี้ยงส่วนตัว</p>;

  return <section className="admin-private-events" aria-labelledby="private-events-title">
    <header className="admin-category-heading">
      <div><p className="admin-kicker">การดำเนินงาน · ข้อมูลสังเคราะห์ในเครื่อง</p><h2 id="private-events-title">งานเลี้ยงส่วนตัว</h2>
        <p>สร้างจากรายการสำรองที่ยืนยันและจัดโซนแล้ว · แสดงเฉพาะข้อมูลการจัดงาน ไม่มีข้อมูลติดต่อผู้จอง</p></div>
      <span className="admin-synthetic-tag">local development</span>
    </header>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    <section className="admin-category-workspace" aria-labelledby="private-event-deposit-policy-title">
      <div className="admin-category-heading"><div><p className="admin-kicker">นโยบายที่กำหนดโดยเจ้าของร้าน</p><h3 id="private-event-deposit-policy-title">เงินมัดจำงานเลี้ยง</h3>
        <p>{depositPolicy?.current ? policyLabel(depositPolicy.current.policy) : "ยังไม่มีนโยบายที่เผยแพร่ · ห้ามเรียกเก็บหรือรับปากเงินมัดจำ"}</p></div>
        <span className="admin-state">{depositPolicy?.current ? `เผยแพร่ revision ${depositPolicy.current.revision}` : "ยังไม่กำหนด"}</span></div>
      {depositPolicy?.latest && depositPolicy.latest.state !== "published" && <p className="admin-form-warning" role="status">ร่างล่าสุด revision {depositPolicy.latest.revision} · {policyLabel(depositPolicy.latest.policy)} · {depositPolicy.latest.state === "draft" ? depositPolicy.latest.verifiedAt ? "ตรวจทานแล้ว" : "รอตรวจทาน" : "รอเผยแพร่"}</p>}
      {canManageDepositPolicy && <div className="admin-private-event-create__fields">
        <label>วิธีจัดการมัดจำ<select disabled={busy || !depositPolicy} value={policyMode} onChange={(event) => setPolicyMode(event.target.value as "no_deposit" | "fixed")}>
          <option value="no_deposit">ไม่เรียกเก็บเงินมัดจำ</option><option value="fixed">จำนวนคงที่ต่อรายการ</option>
        </select></label>
        {policyMode === "fixed" && <label>จำนวนเงินมัดจำ (สตางค์)<input disabled={busy || !depositPolicy} aria-label="จำนวนเงินมัดจำเป็นสตางค์" type="number" min="1" step="1" value={policyAmountSatang} onChange={(event) => setPolicyAmountSatang(event.target.value)} /></label>}
        <button type="button" className="admin-primary-button" disabled={busy || !depositPolicy} onClick={() => void saveDepositPolicy()}>บันทึกร่างนโยบาย</button>
        {depositPolicy?.latest?.state === "draft" && !depositPolicy.latest.verifiedAt && <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => void runDepositPolicyAction("verify")}>ตรวจทานนโยบาย</button>}
        {depositPolicy?.latest?.state === "draft" && Boolean(depositPolicy.latest.verifiedAt) && <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => void runDepositPolicyAction("approve")}>อนุมัตินโยบาย</button>}
        {depositPolicy?.latest?.state === "approved" && <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void runDepositPolicyAction("publish")}>เผยแพร่นโยบาย</button>}
      </div>}
      <p className="admin-form-warning" role="note">ข้อมูลสังเคราะห์ในเครื่องเท่านั้น · ยอดมัดจำที่ผู้จัดการยืนยันจะพักไว้จนกว่าจะจัดสรรเข้าบิลสุดท้าย · การยกเลิกส่งให้เจ้าของพิจารณา ไม่มีคืนหรือริบอัตโนมัติ</p>
    </section>

    {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดข้อมูล…</p> : <>
      <div className="admin-private-event-create admin-category-workspace">
        <div className="admin-category-heading"><div><p className="admin-kicker">รายการที่มีสิทธิ์ใช้งาน</p><h3>สร้างรายการงานเลี้ยง</h3><p>เลือกเฉพาะคำขอที่ยืนยันแล้วและมีการจัดสรรโซน</p></div></div>
        <div className="admin-private-event-create__fields">
          <label>วันที่สำรอง<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label>รายการสำรองที่ยืนยัน<select aria-label="รายการสำรองที่ยืนยันและจัดโซนแล้ว" value={selectedReservationId} onChange={(event) => setSelectedReservationId(event.target.value)} disabled={reservationsLoading || reservations.length === 0}>
            {reservations.length === 0 ? <option value="">ไม่มีรายการยืนยันที่จัดโซนแล้ว</option> : reservations.map((reservation) => <option key={reservation.id} value={reservation.id}>{reservation.reference} · {reservation.requestedTimeLocal} · {reservation.partySize} คน · {reservation.zoneNameTh ?? "จัดโซนแล้ว"}</option>)}
          </select></label>
          <label>ชื่องาน<input value={eventLabel} onChange={(event) => setEventLabel(event.target.value)} maxLength={120} placeholder="ชื่ออ้างอิงสำหรับทีมงาน" /></label>
          <button type="button" className="admin-primary-button" onClick={() => void createEvent()} disabled={!canWrite || busy || !selectedReservation || !eventLabel.trim()}>สร้างงานเลี้ยงจากรายการนี้</button>
        </div>
        {reservationsLoading && <p className="admin-inline-loading" role="status">กำลังโหลดรายการยืนยัน…</p>}
        {!reservationsLoading && reservations.length === 0 && <p className="admin-empty-note">ไม่มีรายการยืนยันพร้อมจัดงานในวันที่เลือก</p>}
      </div>

      <div className="admin-private-event-layout">
        <div className="admin-menu-list" aria-label="รายการงานเลี้ยงส่วนตัว">
          <div className="admin-menu-list__head"><span>วัน · เวลา · จำนวนคน</span><span>สถานะ</span></div>
          {events.length ? events.map((event) => <button key={event.id} type="button" className={`admin-menu-row${selectedEventId === event.id ? " is-selected" : ""}`} aria-pressed={selectedEventId === event.id} disabled={busy} onClick={() => { setSelectedEventId(event.id); setCoordinatorSelection(event.coordinatorUserId ?? ""); }}>
            <span className="admin-menu-row__main"><b>{event.eventLabel}</b><small>{event.businessDate} · {event.requestedTimeLocal} · {event.partySize} คน · {event.zoneId ?? "ยังไม่มีโซน"} · ผู้ประสานงาน: {event.coordinatorDisplayName ?? "ยังไม่กำหนด"}</small></span><span className={`admin-state admin-state--${event.status}`}>{eventStatus(event.status)}</span>
          </button>) : <p className="admin-empty-note">ยังไม่มีรายการงานเลี้ยงสังเคราะห์</p>}
        </div>

        <div className="admin-editor-panel admin-private-event-detail">
          {selectedEvent ? <>
            <div className="admin-editor-panel__head"><div><p className="admin-kicker">รายละเอียดแบบไม่แสดงข้อมูลติดต่อ</p><h3>{selectedEvent.eventLabel}</h3></div><span className={`admin-state admin-state--${selectedEvent.status}`}>{eventStatus(selectedEvent.status)}</span></div>
              <dl><div><dt>วันที่และเวลา</dt><dd>{selectedEvent.businessDate} · {selectedEvent.requestedTimeLocal}</dd></div><div><dt>จำนวนผู้ร่วมงาน</dt><dd>{selectedEvent.partySize} คน</dd></div><div><dt>โซนที่จัดสรร</dt><dd>{selectedEvent.zoneId ?? "ไม่ระบุ"}</dd></div><div><dt>นโยบายมัดจำที่บันทึก</dt><dd>{selectedEvent.depositPolicyRevision === null ? "ยังไม่กำหนด" : `${policyLabel(selectedEvent.depositPolicy)} · revision ${selectedEvent.depositPolicyRevision}`}</dd></div><div><dt>สถานะรายการสั่งล่วงหน้า</dt><dd>{currentPreorders ? preorderStatus(currentPreorders.event.preorderStatus) : "กำลังโหลด…"}</dd></div></dl>
            <section className="admin-private-preorders" aria-labelledby="private-event-coordinator-title">
              <div><p className="admin-kicker">มอบหมายภายใน · ไม่แสดงข้อมูลติดต่อ</p><h4 id="private-event-coordinator-title">ผู้ประสานงาน</h4></div>
              <label>ผู้จัดการที่รับผิดชอบ<select aria-label="ผู้จัดการผู้ประสานงาน" value={coordinatorSelection} onChange={(event) => setCoordinatorSelection(event.target.value)} disabled={!canWrite || busy}>
                <option value="">ยังไม่กำหนด</option>
                {selectedEvent.coordinatorUserId && !coordinators.some((coordinator) => coordinator.id === selectedEvent.coordinatorUserId) && <option value={selectedEvent.coordinatorUserId}>{selectedEvent.coordinatorDisplayName ?? "ผู้จัดการที่ไม่พร้อมใช้งาน"} · ไม่อยู่ในรายชื่อที่ใช้งาน</option>}
                {coordinators.map((coordinator) => <option key={coordinator.id} value={coordinator.id}>{coordinator.displayName}</option>)}
              </select></label>
              <button type="button" className="admin-secondary-button" disabled={!canWrite || busy || coordinatorSelection === (selectedEvent.coordinatorUserId ?? "")} onClick={() => void saveCoordinator()}>บันทึกผู้ประสานงาน</button>
              {!coordinators.length && <p className="admin-empty-note">ไม่มีผู้จัดการสังเคราะห์ที่ใช้งานอยู่</p>}
            </section>
            <section className="admin-private-preorders" aria-labelledby="private-event-preorders-title">
              <div><p className="admin-kicker">รายการเมนู · ตรวจราคาและสถานะอีกครั้งเมื่อผู้ร่วมงานมาถึง</p><h4 id="private-event-preorders-title">สั่งล่วงหน้า</h4></div>
              {!currentPreorders ? <p className="admin-inline-loading" role="status">กำลังโหลดรายการ…</p> : <>
                {currentPreorders.items.map((item) => <article className="admin-private-preorders__saved" key={item.id}><span>{item.itemName}</span><span>{item.quantity} รายการ · {item.locale === "th-TH" ? "ไทย" : "อังกฤษ"}{item.takeaway ? " · กลับบ้าน" : ""}</span>{item.specialInstructions && <small>{item.specialInstructions}</small>}</article>)}
                {canWrite && selectedEvent.status === "scheduled" && ["none", "draft"].includes(currentPreorders.event.preorderStatus) && <div className="admin-private-preorders__editor">
                  {lines.map((line, index) => <fieldset key={index} className="admin-private-preorders__line"><legend>รายการ {index + 1}</legend>
                    <label>เมนูที่เผยแพร่<select aria-label={`รายการ ${index + 1}`} value={line.itemId} onChange={(event) => updateLine(index, { itemId: event.target.value })}><option value="">เลือกเมนู</option>{availableMenu.filter((item) => item.id === line.itemId || !lines.some((other, otherIndex) => otherIndex !== index && other.itemId === item.id)).map((item) => <option key={item.id} value={item.id}>{menuName(item, line.locale)}</option>)}</select></label>
                    <label>ภาษา<select aria-label={`ภาษารายการ ${index + 1}`} value={line.locale} onChange={(event) => updateLine(index, { locale: event.target.value as PreorderDraftLine["locale"] })}><option value="th-TH">ไทย</option><option value="en">English</option></select></label>
                    <label>จำนวน<input aria-label={`จำนวนรายการ ${index + 1}`} type="number" min="1" max="20" value={line.quantity} onChange={(event) => updateLine(index, { quantity: Number(event.target.value) })} /></label>
                    <label>หมายเหตุ (ไม่บังคับ)<input value={line.specialInstructions} maxLength={300} onChange={(event) => updateLine(index, { specialInstructions: event.target.value })} /></label>
                    <label className="admin-private-preorders__takeaway"><input type="checkbox" checked={line.takeaway} onChange={(event) => updateLine(index, { takeaway: event.target.checked })} /> กลับบ้าน</label>
                    {lines.length > 1 && <button type="button" className="admin-secondary-button" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>นำรายการนี้ออก</button>}
                  </fieldset>)}
                  {lines.length < Math.min(20, availableMenu.length) && <button type="button" className="admin-secondary-button" onClick={() => setLines((current) => [...current, blankLine()])}>เพิ่มรายการเมนู</button>}
                  <div className="admin-form-actions"><button type="button" className="admin-primary-button" disabled={busy || !lineItemsValid || !availableMenu.length} onClick={() => void savePreorders()}>บันทึกร่างสั่งล่วงหน้า</button>
                    {currentPreorders.event.preorderStatus === "draft" && <button type="button" className="admin-secondary-button" disabled={busy || currentPreorders.items.length === 0} onClick={() => void approvePreorders()}>อนุมัติรายการสั่งล่วงหน้า</button>}</div>
                </div>}
                {currentPreorders.event.preorderStatus === "approved" && <p className="admin-form-warning" role="status">อนุมัติแล้ว · จะตรวจเมนูและสร้างออร์เดอร์หลังยืนยันการมาถึงเท่านั้น</p>}
                {currentPreorders.event.preorderStatus === "pending_conversion" && <div className="admin-form-actions">
                  <p className="admin-form-warning" role="status">ยืนยันการมาถึงแล้ว · ตรวจสอบราคาและความพร้อมปัจจุบันก่อนส่งเข้าคิว</p>
                  {canWrite && selectedEvent.status === "arrived" && <button type="button" className="admin-primary-button" disabled={busy || !currentPreorders.items.length} onClick={() => void convertPreorders()}>ตรวจสอบและแปลงรายการสั่งล่วงหน้า</button>}
                </div>}
                {currentPreorders.event.preorderStatus === "requires_review" && <div className="admin-form-actions">
                  <p className="admin-form-warning" role="status">ต้องตรวจสอบ: {preorderReviewReasonLabel(currentPreorders.event.preorderReviewReason)} · ระบบจะใช้ราคาเมนูที่เผยแพร่ปัจจุบันหลังยืนยัน</p>
                  {canWrite && selectedEvent.status === "arrived" && <button type="button" className="admin-primary-button" disabled={busy || !currentPreorders.items.length} onClick={() => void convertPreorders(true)}>ยืนยันเมนูปัจจุบันและแปลงรายการ</button>}
                </div>}
                {currentPreorders.event.preorderStatus === "converted" && <p className="admin-success" role="status">ส่งเข้าคิวแล้ว · ออร์เดอร์ {currentPreorders.event.preorderOrderId} · ยอด {currentPreorders.event.preorderOrderTotalSatang?.toLocaleString("th-TH")} สตางค์ · ใบเรียกเก็บเงินสร้างแยกต่างหาก</p>}
                {availableMenu.length === 0 && ["none", "draft"].includes(currentPreorders.event.preorderStatus) && <p className="admin-empty-note">ไม่มีเมนูที่เผยแพร่และพร้อมให้เลือก</p>}
              </>}
            </section>
            <section className="admin-private-preorders" aria-labelledby="private-event-deposit-title">
              <div><p className="admin-kicker">เงินพักไว้ · ตรวจสอบโดยผู้จัดการเท่านั้น</p><h4 id="private-event-deposit-title">มัดจำงานเลี้ยง</h4></div>
              {!deposits || deposits.privateEventId !== selectedEvent.id ? <p className="admin-inline-loading" role="status">กำลังโหลดรายการมัดจำ…</p> : <>
                {deposits.deposits.map((deposit) => <article className="admin-private-preorders__saved" key={deposit.id}>
                  <span>{deposit.amountSatang.toLocaleString("th-TH")} สตางค์ · {deposit.method === "cash" ? "เงินสด" : "โอน"} · {depositStatusLabel(deposit.status)}</span>
                  {deposit.transactionReference && <small>เลขอ้างอิง {deposit.transactionReference}</small>}
                  {deposit.receivedAmountSatang !== null && <small>รับจริง {deposit.receivedAmountSatang.toLocaleString("th-TH")} · เงินทอน {deposit.changeSatang.toLocaleString("th-TH")} สตางค์</small>}
                  {deposit.status === "owner_review" && <small>รอเจ้าของพิจารณา · ไม่มีการคืนหรือริบเงินอัตโนมัติ</small>}
                  {deposit.status === "pending" && canVerifyDeposit && <div className="admin-form-actions">
                    <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void verifyDeposit(deposit)}>ยืนยันยอดรับมัดจำ</button>
                    <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => void rejectDeposit(deposit)}>ปฏิเสธพร้อมเหตุผล</button>
                  </div>}
                  {deposit.status === "verified_held" && canVerifyDeposit && <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void applyDeposit(deposit)}>จัดสรรมัดจำเข้าบิลสุดท้าย</button>}
                </article>)}
                {canWrite && selectedEvent.depositPolicy.mode === "fixed"
                  && !deposits.deposits.some((deposit) => ["pending", "verified_held", "owner_review", "applied"].includes(deposit.status))
                  && <div className="admin-private-event-create__fields">
                    <label>วิธีรับมัดจำ<select value={depositMethod} onChange={(event) => setDepositMethod(event.target.value as "cash" | "bank_transfer")}><option value="cash">เงินสด</option><option value="bank_transfer">โอน / PromptPay</option></select></label>
                    <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void createDeposit()}>บันทึกคำขอมัดจำตามนโยบายงาน</button>
                  </div>}
                <p className="admin-form-warning" role="note">ยอดที่บันทึกอ้างอิงนโยบาย revision ของงานนี้ · เงินที่ยืนยันแล้วจะนับเป็นรายรับเมื่อจัดสรรเข้าบิลสุดท้ายครั้งเดียว</p>
              </>}
            </section>
          </> : <p className="admin-empty-note">เลือกรายการงานเลี้ยงเพื่อดูข้อมูลการจัดงานและจัดการรายการสั่งล่วงหน้า</p>}
        </div>
      </div>
    </>}
  </section>;

  function updateLine(index: number, patch: Partial<PreorderDraftLine>) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line));
  }
}

function blankLine(): PreorderDraftLine {
  return { itemId: "", locale: "th-TH", quantity: 1, specialInstructions: "", takeaway: false };
}

function bangkokDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function eventStatus(status: PrivateEvent["status"]) {
  return ({ scheduled: "กำหนดแล้ว", arrived: "มาถึงแล้ว", cancelled: "ยกเลิก" })[status];
}

function policyLabel(policy: PrivateEvent["depositPolicy"]) {
  return policy.mode === "unconfigured" ? "ยังไม่มีนโยบาย" : policy.mode === "no_deposit"
    ? "ไม่เรียกเก็บมัดจำ" : `มัดจำ ${policy.amountSatang.toLocaleString("th-TH")} สตางค์`;
}

function depositStatusLabel(status: PrivateEventDeposit["status"]) {
  return ({ pending: "รอตรวจสอบ", verified_held: "ยืนยันแล้ว · พักไว้", applied: "จัดสรรเข้าบิลแล้ว", owner_review: "รอเจ้าของพิจารณา", rejected: "ปฏิเสธแล้ว" })[status];
}

function preorderStatus(status: PrivateEvent["preorderStatus"]) {
  return ({ none: "ยังไม่มี", draft: "ร่าง", approved: "อนุมัติแล้ว", pending_conversion: "รอตรวจสอบก่อนใช้งาน", requires_review: "ต้องตรวจสอบ", converted: "แปลงผ่านขั้นตอนบริการแล้ว", cancelled: "ยกเลิก" })[status];
}

function preorderReviewReasonLabel(reason: PrivateEvent["preorderReviewReason"]) {
  return reason === "menu_changed" ? "รายการหรือราคาที่เผยแพร่เปลี่ยนไป"
    : reason === "locale_mismatch" ? "ไม่มีคำแปลที่เผยแพร่สำหรับภาษาของรายการ"
      : "เมนูหรือสถานีเตรียมไม่พร้อม";
}

function menuName(item: MenuItem, locale: "th-TH" | "en") {
  return item.translations.find((translation) => translation.locale === locale)?.name ?? item.name;
}

function errorMessage(reason: unknown, fallback: string) {
  return reason instanceof Error ? reason.message : fallback;
}
