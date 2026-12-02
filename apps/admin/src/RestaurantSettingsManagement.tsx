import { useEffect, useState, type FormEvent } from "react";
import type { AdminRestaurantSettings, AdminSession, PublicMenuItem, QrOrderingSuspension, RestaurantSettings, ServiceItemPolicy } from "../../../packages/contracts/src";
import { getAdminSettings, getQrOrderingSuspension, patchAdminSettings, setQrOrderingSuspension, transitionRestaurantSettings, verifyRestaurantSettings } from "../../../src/client/business-settings-api";
import { fetchPublicMenu } from "../../../src/client/public-api";

const weekdays = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

export function RestaurantSettingsManagement({ session }: { session: AdminSession }) {
  const owner = session.user.role === "owner";
  const [data, setData] = useState<AdminRestaurantSettings | null>(null);
  const [form, setForm] = useState<RestaurantSettings>(emptySettings());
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

  async function reload() {
    setLoading(true); setError("");
    try {
      const result = await getAdminSettings();
      setData(result);
      setForm(result.latest?.settings ?? result.current?.settings ?? emptySettings());
    } catch { setError("โหลดการตั้งค่าไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); }
    finally { setLoading(false); }
  }
  useEffect(() => { let active = true; void getAdminSettings().then((result) => {
    if (active) { setData(result); setForm(result.latest?.settings ?? result.current?.settings ?? emptySettings()); setLoading(false); }
  }).catch(() => { if (active) { setError("โหลดการตั้งค่าไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); setLoading(false); } });
  return () => { active = false; }; }, []);

  useEffect(() => {
    let active = true;
    void getQrOrderingSuspension().then((result) => { if (active) setQrSuspension(result); })
      .catch(() => { if (active) setQrError("โหลดสถานะการหยุด QR ไม่ได้ กรุณาโหลดใหม่ก่อนเปลี่ยนสถานะ"); });
    return () => { active = false; };
  }, []);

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
        directionsUrl: form.directionsUrl, openingHours: form.openingHours,
        enabledLanguages: form.enabledLanguages, orderingDeviceLimit: form.orderingDeviceLimit,
        reservationRequestsEnabled: form.reservationRequestsEnabled,
      };
      const result = await patchAdminSettings(data.latestRevision, patch, session.csrfToken);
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
        : action === "approve" ? "ตรวจทาน revision แล้ว" : "เผยแพร่ projection สังเคราะห์ในเครื่องแล้ว");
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

  return <section className="admin-view admin-business-settings">
    <header className="admin-page-heading"><p className="admin-kicker">ตั้งค่าธุรกิจ · {owner ? "เจ้าของ" : "ผู้จัดการ"}</p><h1>ข้อมูลร้านและนโยบาย</h1><p>{owner ? "เว้นข้อมูลที่ยังไม่ยืนยันไว้เป็นค่าว่าง ทุกการบันทึกเป็น revision และการเผยแพร่ใช้กับสภาพแวดล้อมพัฒนาในเครื่องเท่านั้น" : "ผู้จัดการแก้ไขข้อมูลติดต่อ เวลาเปิดบริการ และภาษาที่ใช้ได้ การเปลี่ยนแปลงจะรอเจ้าของตรวจทานก่อนเผยแพร่"}</p></header>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading || !data ? <p className="admin-inline-loading" role="status">กำลังโหลด revision…</p> : <>
      <div className="admin-settings-state"><span>เผยแพร่แล้ว: {data.current ? `revision ${data.current.revision}` : "ยังไม่มี"}</span><span>ฉบับล่าสุด: {data.latest ? `revision ${data.latest.revision} · ${data.latest.state}` : "ยังไม่มี"}</span><span className="admin-synthetic-tag">ข้อมูลสังเคราะห์ · local only</span>{data.redacted && <span>ซ่อนข้อมูลระดับเจ้าของ</span>}</div>
      <section className="admin-configuration-panel" aria-labelledby="qr-ordering-suspension-heading">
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
      </section>
      {owner && <p className={`admin-configuration-status status-${paymentPolicyStatus(data)}`}>สถานะวิธีชำระจาก revision บันทึกไว้: {paymentPolicyStatus(data) === "missing" ? "ยังไม่ได้กำหนด" : paymentPolicyStatus(data) === "approved" ? "อนุมัติใน local" : "บันทึกเป็นร่าง"}</p>}
      <form className="admin-settings-form" onSubmit={(event) => void save(event)}>
        <fieldset><legend>ชื่อและการติดต่อ</legend><div className="admin-form-grid">
          <TextField label="ชื่อภาษาไทย" value={form.displayNameTh} onChange={(value) => setField("displayNameTh", value)} />
          <TextField label="ชื่อภาษาอังกฤษ" value={form.displayNameEn} onChange={(value) => setField("displayNameEn", value)} />
          <TextField label="โทรศัพท์" value={form.phone} onChange={(value) => setField("phone", value)} />
          <TextField label="อีเมล" value={form.email} onChange={(value) => setField("email", value)} type="email" />
          <TextField label="ที่อยู่ภาษาไทย" value={form.addressTh} onChange={(value) => setField("addressTh", value)} />
          <TextField label="ที่อยู่ภาษาอังกฤษ" value={form.addressEn} onChange={(value) => setField("addressEn", value)} />
          <TextField label="ลิงก์แผนที่ / เส้นทาง (HTTPS)" value={form.directionsUrl} onChange={(value) => setField("directionsUrl", value)} />
          {owner && <TextField label="ผู้ติดต่อด้านความเป็นส่วนตัว" value={form.privacyContact} onChange={(value) => setField("privacyContact", value)} />}
          {owner && <TextField label="ลิงก์ประกาศความเป็นส่วนตัว (HTTPS)" value={form.privacyNoticeUrl} onChange={(value) => setField("privacyNoticeUrl", value)} />}
        </div></fieldset>
        <fieldset><legend>เวลาเปิดบริการ · ยังไม่ถือเป็นข้อมูลจริงจนกว่าจะตรวจทาน</legend><div className="admin-settings-hours">{form.openingHours.map((day) => <div key={day.weekday}>
          <strong>{weekdays[day.weekday]}</strong><select aria-label={`สถานะ ${weekdays[day.weekday]}`} value={day.status} onChange={(event) => setField("openingHours", form.openingHours.map((item) => item.weekday !== day.weekday ? item : { weekday: item.weekday, status: event.target.value as typeof item.status, opensAt: null, closesAt: null }))}>
            <option value="unknown">ยังไม่ทราบ</option><option value="closed">ปิด</option><option value="open">เปิด</option>
          </select>{day.status === "open" && <><input aria-label={`เวลาเปิด ${weekdays[day.weekday]}`} type="time" value={day.opensAt ?? ""} onChange={(event) => setField("openingHours", form.openingHours.map((item) => item.weekday === day.weekday ? { ...item, opensAt: event.target.value || null } : item))} /><input aria-label={`เวลาปิด ${weekdays[day.weekday]}`} type="time" value={day.closesAt ?? ""} onChange={(event) => setField("openingHours", form.openingHours.map((item) => item.weekday === day.weekday ? { ...item, closesAt: event.target.value || null } : item))} /></>}
        </div>)}</div></fieldset>
        {owner && <fieldset><legend>ช่องทางสังคม · HTTPS</legend><div className="admin-form-grid">
          {(["facebook", "instagram", "tiktok", "line"] as const).map((key) => <TextField key={key} label={key} value={form.socialLinks[key]} onChange={(value) => setField("socialLinks", { ...form.socialLinks, [key]: value })} />)}
        </div></fieldset>}
        {owner && <fieldset><legend>วิธีชำระและภาษี · ต้องตรวจทานและอนุมัติโดยเจ้าของ</legend>
          <p className="admin-form-warning">เลือกได้เฉพาะเงินสดหรือโอนธนาคารที่เจ้าของยืนยัน ค่า VAT และภาพ QR ที่ยังไม่ทราบให้เว้นว่างไว้ การบันทึกเป็นร่างยังไม่เปิดใช้การชำระจริง</p>
          <div className="admin-checkbox-row">
            {(["cash", "bank_transfer"] as const).map((method) => <label key={method}><input type="checkbox" checked={form.paymentPolicy.acceptedMethods.includes(method)} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, acceptedMethods: event.target.checked ? [...form.paymentPolicy.acceptedMethods, method] : form.paymentPolicy.acceptedMethods.filter((item) => item !== method) })} />{method === "cash" ? "เงินสด" : "โอนธนาคาร / พร้อมเพย์"}</label>)}
          </div>
          <div className="admin-form-grid">
            <TextField label="รหัสภาพ QR รับชำระที่อนุมัติแล้ว" value={form.paymentPolicy.officialQrMediaAssetId} onChange={(value) => setField("paymentPolicy", { ...form.paymentPolicy, officialQrMediaAssetId: value })} />
            <label><span>อัตรา VAT (%) · เว้นว่างเมื่อยังไม่กำหนด</span><input aria-label="อัตรา VAT (%)" type="number" min="0" max="100" step="0.01" value={form.paymentPolicy.vatRatePercent ?? ""} onChange={(event) => setField("paymentPolicy", { ...form.paymentPolicy, vatRatePercent: event.target.value === "" ? null : Number(event.target.value) })} /></label>
          </div>
          <p className="admin-form-warning">ระบบยอมรับรหัส QR เฉพาะภาพที่ผ่านการอนุมัติและมี derivative; ระบบจะไม่เผยแพร่รหัสนี้ใน public API. ทิปบันทึกแยกจากยอดขาย รวมถึงจำนวน 0 satang</p>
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
    directionsUrl: null, openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown" as const, opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"],
    orderingDeviceLimit: 20, reservationRequestsEnabled: false, emailNotificationsEnabled: false, lineNotificationsEnabled: false,
    paymentPolicy: { acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null },
    privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  };
}

function paymentPolicyStatus(data: AdminRestaurantSettings) {
  const policy = data.latest?.settings.paymentPolicy ?? data.current?.settings.paymentPolicy;
  if (!policy?.acceptedMethods.length) return "missing";
  return data.latest?.state === "approved" || data.latest?.state === "published" ? "approved" : "configured";
}
