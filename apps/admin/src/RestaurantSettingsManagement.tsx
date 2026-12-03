import { useEffect, useState, type FormEvent } from "react";
import { PaymentPolicySchema } from "../../../packages/contracts/src";
import type { AdminConfigurationReadiness, AdminMediaResponse, AdminRestaurantSettings, AdminSession, PublicMenuItem, QrOrderingSuspension, RestaurantSettings, ServiceItemPolicy } from "../../../packages/contracts/src";
import { getAdminMedia, isLocalDevelopmentBrowser } from "../../../src/client/admin-api";
import { getAdminSettings, getConfigurationReadiness, getQrOrderingSuspension, patchAdminSettings, setQrOrderingSuspension, transitionRestaurantSettings, verifyPaymentDestination, verifyRestaurantSettings } from "../../../src/client/business-settings-api";
import { fetchPublicMenu } from "../../../src/client/public-api";

const weekdays = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

export function RestaurantSettingsManagement({ session }: { session: AdminSession }) {
  const owner = session.user.role === "owner";
  const localDevelopment = isLocalDevelopmentBrowser();
  const [data, setData] = useState<AdminRestaurantSettings | null>(null);
  const [readiness, setReadiness] = useState<AdminConfigurationReadiness | null>(null);
  const [form, setForm] = useState<RestaurantSettings>(emptySettings());
  const [paymentQrAssets, setPaymentQrAssets] = useState<AdminMediaResponse["assets"]>([]);
  const [paymentQrMediaLoading, setPaymentQrMediaLoading] = useState(owner);
  const [paymentQrMediaError, setPaymentQrMediaError] = useState(false);
  const [publishedMenuItems, setPublishedMenuItems] = useState<PublicMenuItem[]>([]);
  const [qrSuspension, setQrSuspension] = useState<QrOrderingSuspension | null>(null);
  const [menuLoading, setMenuLoading] = useState(owner);
  const [menuError, setMenuError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [qrError, setQrError] = useState("");
  const [qrNotice, setQrNotice] = useState("");
  const [destinationCheckConfirmed, setDestinationCheckConfirmed] = useState(false);

  async function reload() {
    setLoading(true); setError("");
    try {
      const [result, ready] = await Promise.all([getAdminSettings(), getConfigurationReadiness()]);
      setData(result);
      setReadiness(ready);
      setForm(result.latest?.settings ?? result.current?.settings ?? emptySettings());
    } catch { setError("โหลดการตั้งค่าไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }
  useEffect(() => { let active = true; void Promise.all([getAdminSettings(), getConfigurationReadiness()]).then(([result, ready]) => {
    if (active) { setData(result); setReadiness(ready); setForm(result.latest?.settings ?? result.current?.settings ?? emptySettings()); setLoading(false); }
  }).catch(() => { if (active) { setError("โหลดการตั้งค่าไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); setLoading(false); } });
  return () => { active = false; }; }, []);

  useEffect(() => {
    if (!localDevelopment) return;
    let active = true;
    void getQrOrderingSuspension().then((result) => { if (active) setQrSuspension(result); })
      .catch(() => { if (active) setQrError("โหลดสถานะการหยุด QR ไม่ได้ กรุณาโหลดใหม่ก่อนเปลี่ยนสถานะ"); });
    return () => { active = false; };
  }, [localDevelopment]);

  useEffect(() => {
    if (!owner) return;
    let active = true;
    void getAdminMedia().then(({ assets }) => {
      if (active) setPaymentQrAssets(assets.filter(isSelectablePaymentQr));
    }).catch(() => { if (active) setPaymentQrMediaError(true); })
      .finally(() => { if (active) setPaymentQrMediaLoading(false); });
    return () => { active = false; };
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    let active = true;
    void loadPublishedMenuItems().then((items) => {
      if (active) setPublishedMenuItems(items);
    }).catch(() => { if (active) setMenuError(true); })
      .finally(() => { if (active) setMenuLoading(false); });
    return () => { active = false; };
  }, [owner]);

  function setField<K extends keyof RestaurantSettings>(key: K, value: RestaurantSettings[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const patch = owner ? form : {
        displayNameTh: form.displayNameTh, displayNameEn: form.displayNameEn, phone: form.phone,
        email: form.email, addressTh: form.addressTh, addressEn: form.addressEn,
        directionsUrl: form.directionsUrl, parkingInstructionsTh: form.parkingInstructionsTh,
        parkingInstructionsEn: form.parkingInstructionsEn, openingHours: form.openingHours,
        dateOverrides: form.dateOverrides,
        enabledLanguages: form.enabledLanguages, orderingDeviceLimit: form.orderingDeviceLimit,
        reservationRequestsEnabled: form.reservationRequestsEnabled,
      };
      const result = await patchAdminSettings(data.latestRevision, patch, session.csrfToken);
      setDestinationCheckConfirmed(false);
      await reload(); setNotice(`บันทึก revision ${String(result.revision)} เป็นร่างแล้ว`);
    } catch { setError("บันทึกไม่ได้ ตรวจเวลาเปิดปิด ลิงก์ HTTPS และ revision ล่าสุด"); }
    finally { setBusy(false); }
  }
  async function transition(action: "verify" | "approve" | "publish") {
    if (!owner || !data?.latest) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (action === "verify") await verifyRestaurantSettings(data.latest.revision, session.csrfToken);
      else await transitionRestaurantSettings(data.latest.revision, action, data.latest.revision, session.csrfToken);
      await reload();
      setNotice(action === "verify" ? "ตรวจทานข้อมูลร้านและเวลาเปิดบริการแล้ว"
        : action === "approve" ? "ตรวจทาน revision แล้ว"
          : localDevelopment ? "เผยแพร่ projection สังเคราะห์ในเครื่องแล้ว" : "เผยแพร่การตั้งค่าไว้ในพื้นที่ staging ส่วนตัว ยังไม่เปิดสู่สาธารณะ");
    } catch { setError("เปลี่ยนสถานะไม่ได้ ตรวจ revision และข้อกำหนดช่องทางแจ้งเตือน"); }
    finally { setBusy(false); }
  }
  async function toggleQrSuspension() {
    if (!qrSuspension || qrBusy) return;
    const suspended = !qrSuspension.suspended;
    const confirmation = suspended
      ? "หยุดการสั่งผ่าน QR สำหรับแขกทุกโต๊ะตอนนี้หรือไม่? การเข้าสู่ระบบ QR และคำขอของแขกจะถูกปิดไว้จนกว่าจะเปิดกลับ"
      : "เปิดการสั่งผ่าน QR สำหรับแขกทุกโต๊ะอีกครั้งหรือไม่?";
    if (!window.confirm(confirmation)) return;
    setQrBusy(true); setQrError(""); setQrNotice("");
    try {
      setQrSuspension(await setQrOrderingSuspension(suspended, qrSuspension.revision, session.csrfToken));
      setQrNotice(suspended ? "หยุดการสั่งผ่าน QR สำหรับแขกแล้ว" : "เปิดการสั่งผ่าน QR สำหรับแขกแล้ว");
    } catch {
      setQrError("เปลี่ยนสถานะไม่ได้ สถานะอาจเปลี่ยนจากบัญชีอื่น กรุณาโหลดหน้าใหม่");
    } finally { setQrBusy(false); }
  }

  async function recordPaymentDestinationCheck() {
    if (!owner || !data?.latest || !destinationCheckConfirmed) return;
    const methods = form.paymentPolicy.acceptedMethods.filter((method): method is "bank_transfer" | "promptpay" => method === "bank_transfer" || method === "promptpay");
    if (!methods.length) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await verifyPaymentDestination(data.latest.revision, methods, session.csrfToken);
      await reload();
      setDestinationCheckConfirmed(false);
      setNotice(`บันทึกผลตรวจปลายทางจากแหล่งภายนอกสำหรับ revision ${String(result.revision)} แล้ว`);
    } catch {
      setError("บันทึกผลตรวจไม่ได้ ตรวจว่าทุกปลายทางใน revision นี้ตรงกับแหล่งทางการแล้วและลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  return <section className="admin-view admin-business-settings">
    <header className="admin-page-heading"><p className="admin-kicker">ตั้งค่าธุรกิจ · {owner ? "เจ้าของ" : "ผู้จัดการ"}</p><h1>ข้อมูลร้านและนโยบาย</h1><p>{owner ? localDevelopment ? "เว้นข้อมูลที่ยังไม่ยืนยันไว้เป็นค่าว่าง ทุกการบันทึกเป็น revision และการเผยแพร่ใช้กับข้อมูลสังเคราะห์ในเครื่องเท่านั้น" : "เว้นข้อมูลที่ยังไม่ยืนยันไว้เป็นค่าว่าง ทุกการบันทึกเป็น revision และการเผยแพร่ยังคงอยู่ในพื้นที่ staging ส่วนตัว" : "ผู้จัดการแก้ไขข้อมูลติดต่อ เวลาเปิดบริการ และภาษาที่ใช้ได้ การเปลี่ยนแปลงจะรอเจ้าของตรวจทานก่อนเผยแพร่"}</p></header>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading || !data ? <p className="admin-inline-loading" role="status">กำลังโหลด revision…</p> : <>
      <div className="admin-settings-state"><span>เผยแพร่แล้ว: {data.current ? `revision ${data.current.revision}` : "ยังไม่มี"}</span><span>ฉบับล่าสุด: {data.latest ? `revision ${data.latest.revision} · ${data.latest.state}` : "ยังไม่มี"}</span><span className="admin-synthetic-tag">{localDevelopment ? "ข้อมูลสังเคราะห์ · local only" : "การตั้งค่าจริง · protected staging"}</span>{data.redacted && <span>ซ่อนข้อมูลระดับเจ้าของ</span>}</div>
      {localDevelopment ? <section className="admin-configuration-panel" aria-labelledby="qr-ordering-suspension-heading">
        <div className="admin-configuration-panel__heading"><div><p className="admin-kicker">ควบคุมฉุกเฉิน</p><h2 id="qr-ordering-suspension-heading">การสั่งผ่าน QR สำหรับแขก</h2></div>
          {qrSuspension && <span className={`admin-synthetic-tag${qrSuspension.suspended ? " is-suspended" : ""}`}>{qrSuspension.suspended ? "หยุดอยู่" : "เปิดอยู่"} · revision {qrSuspension.revision}</span>}
        </div>
        <p>การหยุดนี้บล็อกการเข้าใช้ QR และคำสั่งหรือคำขอบริการจากแขกทุกโต๊ะ การหยุดไม่ลบเซสชัน ไม่เปลี่ยนสถานะโต๊ะ และไม่หยุดงานของพนักงาน</p>
        {qrError && <p className="admin-alert" role="alert">{qrError}</p>}{qrNotice && <p className="admin-success" role="status">{qrNotice}</p>}
        {qrSuspension ? session.capabilities.includes("settings:write") || session.capabilities.includes("*")
          ? <div className="admin-form-actions"><button className={qrSuspension.suspended ? "admin-primary-button" : "admin-secondary-button"} type="button" disabled={qrBusy} onClick={() => void toggleQrSuspension()}>
              {qrBusy ? "กำลังบันทึก…" : qrSuspension.suspended ? "เปิด QR สำหรับแขกอีกครั้ง" : "หยุด QR สำหรับแขกฉุกเฉิน"}
            </button></div>
          : <p className="admin-form-warning">บัญชีนี้ดูสถานะได้ แต่ไม่มีสิทธิ์เปลี่ยนการตั้งค่าฉุกเฉิน</p>
          : <p className="admin-inline-loading" role="status">กำลังโหลดสถานะ QR…</p>}
      </section> : <p className="admin-form-warning">การควบคุม QR ฉุกเฉินสำหรับข้อมูลจริงรอการรับรองเส้นทางปฏิบัติงานแบบป้องกัน</p>}
      {owner && <p className={`admin-configuration-status status-${readiness?.configuration.categories["billing-settlement-evidence"].status ?? "pending_verification"}`}>สถานะวิธีชำระจาก revision บันทึกไว้: {paymentReadinessLabel(readiness?.configuration.categories["billing-settlement-evidence"].status)}</p>}
      <form className="admin-settings-form" onSubmit={(event) => void save(event)}>
        <fieldset><legend>ชื่อและการติดต่อ</legend><div className="admin-form-grid">
          <TextField label="ชื่อภาษาไทย" value={form.displayNameTh} onChange={(value) => setField("displayNameTh", value)} />
          <TextField label="ชื่อภาษาอังกฤษ" value={form.displayNameEn} onChange={(value) => setField("displayNameEn", value)} />
          <TextField label="โทรศัพท์" value={form.phone} onChange={(value) => setField("phone", value)} />
          <TextField label="อีเมล" value={form.email} onChange={(value) => setField("email", value)} type="email" />
          <TextField label="ที่อยู่ภาษาไทย" value={form.addressTh} onChange={(value) => setField("addressTh", value)} />
          <TextField label="ที่อยู่ภาษาอังกฤษ" value={form.addressEn} onChange={(value) => setField("addressEn", value)} />
          <TextField label="ลิงก์แผนที่ / เส้นทาง (HTTPS)" value={form.directionsUrl} onChange={(value) => setField("directionsUrl", value)} />
          <label><span>คำแนะนำเรื่องที่จอดรถ ภาษาไทย</span><textarea maxLength={500} value={form.parkingInstructionsTh ?? ""} onChange={(event) => setField("parkingInstructionsTh", event.target.value || null)} /></label>
          <label><span>Parking instructions in English</span><textarea maxLength={500} value={form.parkingInstructionsEn ?? ""} onChange={(event) => setField("parkingInstructionsEn", event.target.value || null)} /></label>
          {owner && <TextField label="ผู้ติดต่อด้านความเป็นส่วนตัว" value={form.privacyContact} onChange={(value) => setField("privacyContact", value)} />}
          {owner && <TextField label="ลิงก์ประกาศความเป็นส่วนตัว (HTTPS)" value={form.privacyNoticeUrl} onChange={(value) => setField("privacyNoticeUrl", value)} />}
        </div></fieldset>
        <fieldset><legend>เวลาเปิดบริการ · ยังไม่ถือเป็นข้อมูลจริงจนกว่าจะตรวจทาน</legend><div className="admin-settings-hours">{form.openingHours.map((day) => <div key={day.weekday}>
          <strong>{weekdays[day.weekday]}</strong><select aria-label={`สถานะ ${weekdays[day.weekday]}`} value={day.status} onChange={(event) => setField("openingHours", form.openingHours.map((item) => item.weekday !== day.weekday ? item : { weekday: item.weekday, status: event.target.value as typeof item.status, opensAt: null, closesAt: null }))}>
            <option value="unknown">ยังไม่ทราบ</option><option value="closed">ปิด</option><option value="open">เปิด</option>
          </select>{day.status === "open" && <><input aria-label={`เวลาเปิด ${weekdays[day.weekday]}`} type="time" value={day.opensAt ?? ""} onChange={(event) => setField("openingHours", form.openingHours.map((item) => item.weekday === day.weekday ? { ...item, opensAt: event.target.value || null } : item))} /><input aria-label={`เวลาปิด ${weekdays[day.weekday]}`} type="time" value={day.closesAt ?? ""} onChange={(event) => setField("openingHours", form.openingHours.map((item) => item.weekday === day.weekday ? { ...item, closesAt: event.target.value || null } : item))} /></>}
        </div>)}</div></fieldset>
        <fieldset><legend>วันหยุดและเวลาเปิดพิเศษ · วันที่ยังไม่กำหนดให้เว้นว่าง</legend>
          <p className="admin-form-warning">รายการวันที่มีผลแทนเวลาเปิดประจำสัปดาห์เฉพาะวันนั้น ใช้ปิดทั้งวันหรือกำหนดเวลาเปิดพิเศษ ค่าเริ่มต้นไม่มีวันใดถูกกำหนด; service window และวันปิดรับจองต้องตั้งแยกใน Reservations</p>
          <div className="admin-settings-hours">{form.dateOverrides.map((override, index) => <div key={`${override.date}-${index}`}>
            <input aria-label={`วันพิเศษ วันที่ ${index + 1}`} type="date" value={override.date} onChange={(event) => setField("dateOverrides", form.dateOverrides.map((item, itemIndex) => itemIndex === index ? { ...item, date: event.target.value } : item))} />
            <select aria-label={`สถานะวันหยุดพิเศษ ${index + 1}`} value={override.status} onChange={(event) => setField("dateOverrides", form.dateOverrides.map((item, itemIndex) => itemIndex !== index ? item : event.target.value === "closed"
              ? { date: item.date, status: "closed", opensAt: null, closesAt: null }
              : event.target.value === "open" ? { date: item.date, status: "open", opensAt: null, closesAt: null }
                : { date: item.date, status: "unknown", opensAt: null, closesAt: null }))}>
              <option value="unknown">เลือกสถานะ</option><option value="closed">ปิดทั้งวัน</option><option value="open">เปิดตามเวลาพิเศษ</option>
            </select>
            {override.status === "open" && <><input aria-label={`เวลาเปิดพิเศษ ${index + 1}`} type="time" value={override.opensAt ?? ""} onChange={(event) => setField("dateOverrides", form.dateOverrides.map((item, itemIndex) => itemIndex === index ? { ...item, opensAt: event.target.value || null } : item))} /><input aria-label={`เวลาปิดพิเศษ ${index + 1}`} type="time" value={override.closesAt ?? ""} onChange={(event) => setField("dateOverrides", form.dateOverrides.map((item, itemIndex) => itemIndex === index ? { ...item, closesAt: event.target.value || null } : item))} /></>}
            <button className="admin-secondary-button" type="button" aria-label={`ลบแถววันพิเศษ ${index + 1}`} onClick={() => setField("dateOverrides", form.dateOverrides.filter((_, itemIndex) => itemIndex !== index))}>ลบวันที่</button>
          </div>)}</div>
          <button className="admin-secondary-button" type="button" disabled={form.dateOverrides.length >= 366} onClick={() => setField("dateOverrides", [...form.dateOverrides, { date: "", status: "unknown", opensAt: null, closesAt: null }])}>เพิ่มวันหยุดหรือเวลาเปิดพิเศษ</button>
        </fieldset>
        {owner && <fieldset><legend>ช่องทางสังคม · HTTPS</legend><div className="admin-form-grid">
          {(["facebook", "instagram", "tiktok", "line"] as const).map((key) => <TextField key={key} label={key} value={form.socialLinks[key]} onChange={(value) => setField("socialLinks", { ...form.socialLinks, [key]: value })} />)}
        </div></fieldset>}
        {owner && <fieldset><legend>การชำระเงิน · ปลายทางและคำแนะนำสำหรับแขก</legend>
          <p className="admin-form-warning">เลือกเฉพาะช่องทางที่ร้านยืนยันแล้ว ค่าเริ่มต้นยังว่างและไม่เปิดรับเงินจริง การโอน PromptPay จะบันทึกในรายงานการเงินเป็น bank transfer; รายงานไม่ได้สร้างหมวดบัญชีใหม่</p>
          <div className="admin-checkbox-row">
            {(["cash", "bank_transfer", "promptpay"] as const).map((method) => <label key={method}><input type="checkbox" checked={form.paymentPolicy.acceptedMethods.includes(method)} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, acceptedMethods: event.target.checked ? [...form.paymentPolicy.acceptedMethods, method] : form.paymentPolicy.acceptedMethods.filter((item) => item !== method) })} />{method === "cash" ? "เงินสด" : method === "promptpay" ? "พร้อมเพย์" : "โอนธนาคาร"}</label>)}
          </div>
          <div className="admin-form-grid">
            <label><span>ภาพ QR รับชำระที่อนุมัติแล้ว</span><select aria-label="ภาพ QR รับชำระที่อนุมัติแล้ว" disabled={paymentQrMediaLoading || paymentQrMediaError} value={form.paymentPolicy.officialQrMediaAssetId ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, officialQrMediaAssetId: event.target.value || null })}>
              <option value="">ยังไม่เลือกภาพ</option>
              {form.paymentPolicy.officialQrMediaAssetId && !paymentQrAssets.some((asset) => asset.id === form.paymentPolicy.officialQrMediaAssetId)
                && <option value={form.paymentPolicy.officialQrMediaAssetId}>ภาพเดิมไม่พร้อมใช้งาน · เลือกใหม่หรือล้าง</option>}
              {paymentQrAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.alt ?? asset.id} · {asset.category}</option>)}
            </select></label>
            {paymentQrMediaLoading && <small role="status">กำลังโหลดภาพที่ผ่านการตรวจสอบ…</small>}
            {paymentQrMediaError && <small role="alert">โหลดรายการภาพที่ผ่านการตรวจสอบไม่ได้ กรุณาโหลดหน้าใหม่ก่อนบันทึก</small>}
            {!paymentQrMediaLoading && !paymentQrMediaError && <small>อัปโหลดภาพ QR ทางการใน Media Studio และรอการอนุมัติก่อนกลับมาเลือกที่นี่ได้ เว้นว่างไว้หากยังไม่มีภาพที่ยืนยันแล้ว</small>}
            <TextField type="password" label="ธนาคาร · เว้นว่างหากยังไม่เลือกโอนธนาคาร" value={form.paymentPolicy.destination.bankName} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, destination: { ...form.paymentPolicy.destination, bankName: value } })} />
            <TextField type="password" label="ชื่อบัญชีรับโอน" value={form.paymentPolicy.destination.accountHolderName} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, destination: { ...form.paymentPolicy.destination, accountHolderName: value } })} />
            <TextField type="password" label="เลขบัญชี · ซ่อนค่าเมื่อแสดงบนหน้าจอ" value={form.paymentPolicy.destination.accountNumber} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, destination: { ...form.paymentPolicy.destination, accountNumber: value } })} />
            <TextField type="password" label="หมายเลขพร้อมเพย์ · ซ่อนค่าเมื่อแสดงบนหน้าจอ" value={form.paymentPolicy.destination.promptPayIdentifier} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, destination: { ...form.paymentPolicy.destination, promptPayIdentifier: value } })} />
          </div>
          <div className="admin-form-grid">
            <label><span>คำแนะนำการชำระ ภาษาไทย</span><textarea maxLength={500} value={form.paymentPolicy.destination.instructionsTh ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, destination: { ...form.paymentPolicy.destination, instructionsTh: event.target.value || null } })} /></label>
            <label><span>คำแนะนำการชำระ ภาษาอังกฤษ</span><textarea maxLength={500} value={form.paymentPolicy.destination.instructionsEn ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, destination: { ...form.paymentPolicy.destination, instructionsEn: event.target.value || null } })} /></label>
          </div>
          <p className="admin-form-warning">ธนาคารและหมายเลขบัญชีเป็น owner-only revisioned settings; input จะแสดงแบบปิดบังหลังบันทึก. Manager และ readiness ไม่ได้รับค่าปลายทาง. การตรวจทาน profile ไม่พอให้เผยแพร่การโอนต่อแขก; owner ต้องบันทึกผลตรวจปลายทางแยกก่อน. รหัส QR ใช้ได้เมื่อภาพและ derivative ผ่านการอนุมัติเท่านั้น.</p>
          {owner && data.latest?.state === "draft" && form.paymentPolicy.acceptedMethods.some((method) => method === "bank_transfer" || method === "promptpay") && <div className="admin-payment-verification">
            <label><input type="checkbox" checked={destinationCheckConfirmed} onChange={(event) => setDestinationCheckConfirmed(event.target.checked)} />ฉันตรวจสอบปลายทางที่เลือกทั้งหมดกับแหล่งทางการของธนาคารหรือ PromptPay นอกแอปแล้ว และยืนยันว่าตรงกับรายละเอียดข้างต้น</label>
            <button className="admin-secondary-button" type="button" disabled={busy || !destinationCheckConfirmed} onClick={() => void recordPaymentDestinationCheck()}>{busy ? "กำลังบันทึก…" : "บันทึกผลตรวจปลายทางแยกจากข้อมูลร้าน"}</button>
            <small>ระบบไม่เชื่อมบัญชีธนาคาร ไม่อ่าน credential และไม่เก็บ statement; audit เก็บเฉพาะวิธีชำระ revision และเวลา owner ยืนยัน. สถานะนี้เป็น owner-reported external check.</small>
          </div>}
        </fieldset>}
        {owner && <fieldset><legend>ภาษี · ค่าที่ยังไม่ทราบต้องปล่อยว่าง</legend>
          <p className="admin-form-warning">ค่าภาษีไม่ขัดขวางการเผยแพร่ข้อมูลร้านทั่วไป แต่ใบเสร็จปัจจุบันเป็นเอกสารธรรมดาเท่านั้น; ระบบปิดการออกใบกำกับภาษีไว้จนกว่าจะผ่านการอนุมัติด้านกฎหมายและเจ้าของ</p>
          <div className="admin-form-grid">
            <label><span>สถานะ VAT · ยังไม่กำหนดเมื่อไม่ทราบ</span><select aria-label="สถานะ VAT" value={form.paymentPolicy.tax.registrationStatus} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, registrationStatus: event.target.value as typeof form.paymentPolicy.tax.registrationStatus } })}>
              <option value="unconfigured">ยังไม่ทราบ</option><option value="registered">จดทะเบียนแล้ว</option><option value="not_registered">ไม่ได้จดทะเบียน</option>
            </select></label>
            <label><span>การรวมภาษีในราคา</span><select aria-label="การรวมภาษีในราคา" value={form.paymentPolicy.tax.treatment} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, treatment: event.target.value as typeof form.paymentPolicy.tax.treatment } })}>
              <option value="unconfigured">ยังไม่ทราบ</option><option value="vat_inclusive">รวม VAT</option><option value="vat_exclusive">ไม่รวม VAT</option><option value="not_applicable">ไม่เกี่ยวข้อง</option>
            </select></label>
            <TextField label="ชื่อจดทะเบียนภาษาไทย" value={form.paymentPolicy.tax.registeredNameTh} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, registeredNameTh: value } })} />
            <TextField label="ชื่อจดทะเบียนภาษาอังกฤษ" value={form.paymentPolicy.tax.registeredNameEn} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, registeredNameEn: value } })} />
            <TextField label="ที่อยู่จดทะเบียนภาษาไทย" value={form.paymentPolicy.tax.registeredAddressTh} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, registeredAddressTh: value } })} />
            <TextField label="ที่อยู่จดทะเบียนภาษาอังกฤษ" value={form.paymentPolicy.tax.registeredAddressEn} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, registeredAddressEn: value } })} />
            <TextField type="password" label="เลขประจำตัวผู้เสียภาษี" value={form.paymentPolicy.tax.taxpayerId} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, taxpayerId: value } })} />
            <TextField label="รหัสสาขา · เว้นว่างเมื่อยังไม่ทราบ" value={form.paymentPolicy.tax.branchCode} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, tax: { ...form.paymentPolicy.tax, branchCode: value } })} />
            <label><span>อัตรา VAT (%) · ว่างหมายถึงยังไม่ทราบ</span><input aria-label="อัตรา VAT (%)" type="number" min="0" max="100" step="0.01" value={form.paymentPolicy.vatRatePercent ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, vatRatePercent: event.target.value === "" ? null : Number(event.target.value) })} /></label>
          </div>
        </fieldset>}
        {owner && <fieldset><legend>รูปแบบใบเสร็จและเครื่องพิมพ์ · ไม่เปลี่ยนเลขอ้างอิงเดิม</legend>
          <p className="admin-form-warning">เลขที่ใบเสร็จถูกสร้างตามลำดับ REC-YYYYMMDD-XXXX เพื่อรักษาการตรวจสอบย้อนหลัง ไม่ใช่ข้อมูลที่แก้ได้</p>
          <div className="admin-form-grid">
            <TextField label="ชื่อที่แสดงบนใบเสร็จ ภาษาไทย" value={form.paymentPolicy.receipt.displayNameTh} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, displayNameTh: value } })} />
            <TextField label="ชื่อที่แสดงบนใบเสร็จ ภาษาอังกฤษ" value={form.paymentPolicy.receipt.displayNameEn} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, displayNameEn: value } })} />
            <TextField label="ที่อยู่ใบเสร็จ ภาษาไทย" value={form.paymentPolicy.receipt.addressTh} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, addressTh: value } })} />
            <TextField label="ที่อยู่ใบเสร็จ ภาษาอังกฤษ" value={form.paymentPolicy.receipt.addressEn} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, addressEn: value } })} />
            <label><span>ความกว้างกระดาษ · ยังไม่ทราบเมื่อว่าง</span><select aria-label="ความกว้างกระดาษ" value={form.paymentPolicy.receipt.paperWidthMm ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, paperWidthMm: event.target.value === "" ? null : Number(event.target.value) as 58 | 80 } })}>
              <option value="">ยังไม่ทราบ</option><option value="58">58 มม.</option><option value="80">80 มม.</option>
            </select></label>
            <TextField label="รุ่นเครื่องพิมพ์ · เว้นว่างเมื่อยังไม่ทราบ" value={form.paymentPolicy.receipt.printerModel} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, printerModel: value } })} />
            <label><span>มีขั้นตอนสำรองด้วยกระดาษ</span><select aria-label="มีขั้นตอนสำรองด้วยกระดาษ" value={form.paymentPolicy.receipt.manualFallbackEnabled === null ? "unknown" : String(form.paymentPolicy.receipt.manualFallbackEnabled)} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, manualFallbackEnabled: event.target.value === "unknown" ? null : event.target.value === "true" } })}>
              <option value="unknown">ยังไม่ทราบ</option><option value="true">มี</option><option value="false">ไม่มี</option>
            </select></label>
            <label><span>ขั้นตอนสำรองภาษาไทย</span><textarea maxLength={500} value={form.paymentPolicy.receipt.manualFallbackInstructionsTh ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, manualFallbackInstructionsTh: event.target.value || null } })} /></label>
            <label><span>ขั้นตอนสำรองภาษาอังกฤษ</span><textarea maxLength={500} value={form.paymentPolicy.receipt.manualFallbackInstructionsEn ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, receipt: { ...form.paymentPolicy.receipt, manualFallbackInstructionsEn: event.target.value || null } })} /></label>
          </div>
        </fieldset>}
        {owner && <fieldset><legend>บริการน้ำแข็งและบรรจุภัณฑ์ · ยังไม่กำหนดจนกว่าเจ้าของจะเผยแพร่</legend>
          <p className="admin-form-warning">เลือก “รวมโดยไม่มีค่าใช้จ่าย” เฉพาะเมื่อตรวจสอบแล้ว หากเป็นรายการคิดเงินให้เลือกเมนูที่เผยแพร่ ระบบจะเพิ่มรายการผ่านคำสั่งซื้อปกติและใช้ราคาจากเซิร์ฟเวอร์ ค่าเริ่มต้นยังไม่กำหนด</p>
          <div className="admin-form-grid">
            <PolicyEditor label="นโยบายน้ำแข็ง" policy={form.icePolicy} items={publishedMenuItems} loading={menuLoading} onChange={(value) => setField("icePolicy", value)} />
            <PolicyEditor label="นโยบายบรรจุภัณฑ์กลับบ้าน" policy={form.takeawayPackagingPolicy} items={publishedMenuItems} loading={menuLoading} onChange={(value) => setField("takeawayPackagingPolicy", value)} />
          </div>
          {menuError && <p className="admin-form-warning" role="alert">โหลดเมนูที่เผยแพร่ไม่ได้ จึงเลือกหรือยืนยันรายการคิดเงินไม่ได้</p>}
          <p className="admin-form-warning">จานและช้อนส้อมเพิ่มเติมเป็นคำขอไม่มีค่าใช้จ่ายตามการสาธิต การบันทึกเป็นร่างยังไม่เปลี่ยนนโยบายที่ลูกค้าเห็น</p>
        </fieldset>}
        <fieldset><legend>การสั่งอาหารผ่าน QR · synthetic local</legend><label>จำนวนอุปกรณ์ต่อเซสชัน<input aria-label="จำนวนอุปกรณ์ต่อเซสชัน" type="number" min="1" max="100" value={form.orderingDeviceLimit} onChange={(event) => setField("orderingDeviceLimit", Number(event.target.value))} /></label><p className="admin-form-warning">ค่าเริ่มต้น 20 เครื่อง ใช้กับการทดสอบในเครื่องเท่านั้น การสแกน QR ที่คัดลอกยังเป็นความเสี่ยงที่ต้องตรวจสอบก่อนใช้จริง</p></fieldset>
        <fieldset><legend>ภาษาและการเปิดใช้</legend><div className="admin-checkbox-row">
          <label><input type="checkbox" checked disabled />ภาษาไทย</label>
          <label><input type="checkbox" checked={form.enabledLanguages.includes("en")} onChange={(event) => setField("enabledLanguages", event.target.checked ? ["th", "en"] : ["th"])} />ภาษาอังกฤษ</label>
          <label><input type="checkbox" checked={form.reservationRequestsEnabled} onChange={(event) => setField("reservationRequestsEnabled", event.target.checked)} />รับคำขอสำรองที่นั่งใน local</label>
          {owner && <label><input type="checkbox" checked={form.emailNotificationsEnabled} onChange={(event) => setField("emailNotificationsEnabled", event.target.checked)} />อีเมล</label>}
          {owner && <label><input type="checkbox" checked={form.lineNotificationsEnabled} onChange={(event) => setField("lineNotificationsEnabled", event.target.checked)} />LINE</label>}
        </div><p className="admin-form-warning">อีเมลและ LINE ยังไม่มีผู้ให้บริการที่อนุมัติ จึงเผยแพร่การเปิดใช้ไม่ได้ · ภาษาเยอรมันและจีนยังไม่เปิด</p></fieldset>
        <div className="admin-form-actions"><button className="admin-primary-button" type="submit" disabled={busy}>{busy ? "กำลังบันทึก…" : "บันทึกร่าง revision ใหม่"}</button>
          {owner && data.latest?.state === "draft" && <>
            <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("verify")}>ยืนยันข้อมูลร้านและเวลาเปิดบริการ</button>
            <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("approve")}>ตรวจทาน revision</button>
          </>}
          {owner && data.latest?.state === "approved" && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("publish")}>เผยแพร่ในเครื่อง</button>}
        </div>
      </form>
    </>}
  </section>;
}

function TextField({ label, value, onChange, type = "text" }: { label: string; value: string | null; onChange: (value: string | null) => void; type?: string }) {
  return <label><span>{label}</span><input type={type} value={value ?? ""} onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)} /></label>;
}

function PolicyEditor({ label, policy, items, loading, onChange }: {
  label: string; policy: ServiceItemPolicy; items: PublicMenuItem[]; loading: boolean; onChange: (policy: ServiceItemPolicy) => void;
}) {
  const selectedItemId = policy.mode === "menu_item" ? policy.menuItemId : "";
  const selectedItemAvailable = items.some((item) => item.id === selectedItemId);
  return <div className="admin-policy-editor">
    <label>{label}<select aria-label={`${label} · รูปแบบ`} value={policy.mode} onChange={(event) => {
      const mode = event.target.value;
      if (mode === "unconfigured") onChange({ mode });
      else if (mode === "included") onChange({ mode });
      else if (mode === "menu_item" && items.length) onChange({ mode, menuItemId: items[0]!.id });
    }}>
      <option value="unconfigured">ยังไม่กำหนด</option>
      <option value="included">รวมโดยไม่มีค่าใช้จ่าย</option>
      <option value="menu_item" disabled={items.length === 0}>ใช้รายการเมนูที่เผยแพร่และคิดราคาปกติ</option>
    </select></label>
    {policy.mode === "menu_item" && <label>รายการเมนูที่เผยแพร่<select aria-label={`${label} · รายการเมนู`} value={selectedItemId}
      disabled={loading || items.length === 0} onChange={(event) => onChange({ mode: "menu_item", menuItemId: event.target.value })}>
      {!selectedItemAvailable && <option value={selectedItemId}>รายการปัจจุบันไม่เผยแพร่หรือไม่พร้อมใช้งาน</option>}
      {items.map((item) => <option value={item.id} key={item.id}>{item.name} · {(item.priceSatang / 100).toFixed(2)} THB</option>)}
    </select></label>}
    {policy.mode === "menu_item" && <p>ลูกค้าจะสั่งรายการนี้ผ่านเมนูปกติ; ใช้ราคาปัจจุบันที่เซิร์ฟเวอร์ตรวจสอบ</p>}
  </div>;
}

async function loadPublishedMenuItems(): Promise<PublicMenuItem[]> {
  const items: PublicMenuItem[] = [];
  for (let offset = 0; offset <= 1000; offset += 50) {
    const page = await fetchPublicMenu("th-TH", { limit: 50, offset });
    items.push(...page.items.filter((item) => item.orderable));
    if (!page.pagination.hasMore) break;
  }
  return items;
}

function emptySettings(): RestaurantSettings {
  return {
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null, parkingInstructionsTh: null, parkingInstructionsEn: null, openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown" as const, opensAt: null, closesAt: null })), dateOverrides: [],
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"],
    orderingDeviceLimit: 20, reservationRequestsEnabled: false, emailNotificationsEnabled: false, lineNotificationsEnabled: false,
    paymentPolicy: PaymentPolicySchema.parse({}),
    privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  };
}

function isSelectablePaymentQr(asset: AdminMediaResponse["assets"][number]) {
  return !asset.archived && asset.rightsState === "approved"
    && (asset.localDevelopmentApproved || asset.publicationStatus === "approved")
    && asset.derivativeCount > 0;
}

function paymentReadinessLabel(status: AdminConfigurationReadiness["configuration"]["categories"]["billing-settlement-evidence"]["status"] | undefined) {
  return status === "missing" ? "ปลายทางหรือรายละเอียดใบเสร็จยังไม่ครบ"
    : status === "pending_verification" ? "รอการยืนยันปลายทางหรือการตั้งค่าภาษีที่ยังไม่ทราบ"
      : status === "externally_blocked" ? "รอหลักฐานจากผู้ให้บริการภายนอก"
        : status === "invalid" ? "ข้อมูลมีข้อผิดพลาด"
          : status === "approved" ? "owner เผยแพร่ revision ใน local"
            : status === "verified" ? "ตรวจสอบ revision แล้วใน local"
              : status === "configured" ? "กำหนดค่าใน revision แล้ว" : "ยังไม่ได้กำหนด";
}
