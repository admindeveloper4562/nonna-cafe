import { useEffect, useState, type FormEvent } from "react";
import type { AdminConfigurationReadiness, AdminPreparationStations, AdminSession, PreparationStationsSettings } from "../../../packages/contracts/src";
import { isLocalDevelopmentBrowser } from "../../../src/client/admin-api";
import { getConfigurationReadiness, getPreparationStations, savePreparationStationsDraft, transitionPreparationStations, verifyPreparationStations } from "../../../src/client/business-settings-api";

const categoryLabels: Record<keyof AdminConfigurationReadiness["configuration"]["categories"], string> = {
  governance: "การกำกับดูแล",
  "business-identity": "ข้อมูลธุรกิจ",
  "privacy-lifecycle": "ความเป็นส่วนตัวและวงจรข้อมูล",
  "brand-media-website": "แบรนด์ สื่อ และเว็บไซต์",
  "identity-security-access": "ตัวตน ความปลอดภัย และการเข้าถึง",
  "employees-permissions": "พนักงานและสิทธิ์",
  "employee-roster": "ทะเบียนพนักงานที่ใช้งานอยู่",
  "role-capabilities": "เมทริกซ์ความสามารถและสิทธิ์",
  "staff-ordering-roles": "ผู้รับออร์เดอร์ที่ยืนยันตัวตนแล้ว",
  "fulfillment-roles": "บทบาทบริการและครัว",
  "reservations-events": "การจองและกิจกรรม",
  "zones-tables-dining": "โซน โต๊ะ และการรับประทาน",
  "qr-orders-service": "QR การสั่งอาหาร และบริการ",
  "preparation-delivery-cleaning": "สถานีเตรียมอาหาร ส่งอาหาร และทำความสะอาด",
  "billing-settlement-evidence": "การเรียกเก็บ ชำระ และหลักฐาน",
  "dashboards-ipad-cms": "แดชบอร์ดและ CMS บน iPad",
  "marketing-bi": "การตลาดและข้อมูลธุรกิจ",
  "infrastructure-integrations": "โครงสร้างพื้นฐานและการเชื่อมต่อ",
  "backup-continuity-handover": "สำรองข้อมูลและส่งมอบงาน",
};

const statusLabels: Record<AdminConfigurationReadiness["configuration"]["categories"]["governance"]["status"], string> = {
  missing: "ยังไม่ได้กำหนด",
  configured: "บันทึกแล้ว",
  invalid: "ข้อมูลไม่ถูกต้อง",
  pending_verification: "รอตรวจสอบ",
  verified: "ตรวจสอบแล้ว",
  approved: "อนุมัติแล้ว",
  externally_blocked: "รอการดำเนินการภายนอก",
};

const providerLabels: Record<AdminConfigurationReadiness["providers"][number]["status"], string> = {
  missing: "ยังไม่ได้กำหนด",
  configured: "ตั้งค่าแล้ว",
  pending_verification: "รอตรวจสอบ",
  verified: "ตรวจสอบแล้ว",
  connected: "เชื่อมต่อแล้ว",
  externally_blocked: "ยังไม่อนุญาตให้เชื่อมต่อจริง",
};

const setupSteps: { category: keyof AdminConfigurationReadiness["configuration"]["categories"]; section: string }[] = [
  { category: "governance", section: "Settings" },
  { category: "business-identity", section: "Settings" },
  { category: "brand-media-website", section: "Website" },
  { category: "identity-security-access", section: "Users and Permissions" },
  { category: "employees-permissions", section: "Employees" },
  { category: "reservations-events", section: "Reservations" },
  { category: "zones-tables-dining", section: "Zones and Tables" },
  { category: "qr-orders-service", section: "Digital Menu" },
  { category: "preparation-delivery-cleaning", section: "Settings" },
  { category: "billing-settlement-evidence", section: "Settings" },
  { category: "dashboards-ipad-cms", section: "Analytics" },
  { category: "marketing-bi", section: "Marketing" },
  { category: "privacy-lifecycle", section: "Privacy & Data" },
  { category: "infrastructure-integrations", section: "System Health" },
  { category: "backup-continuity-handover", section: "System Health" },
];

export function ConfigurationManagement({ session, onNavigate }: { session: AdminSession; onNavigate?: (section: string) => void }) {
  const owner = session.user.role === "owner";
  const localDevelopment = isLocalDevelopmentBrowser();
  const [stations, setStations] = useState<AdminPreparationStations | null>(null);
  const [readiness, setReadiness] = useState<AdminConfigurationReadiness | null>(null);
  const [form, setForm] = useState<PreparationStationsSettings>(emptyStations());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const [stationData, readinessData] = await Promise.all([getPreparationStations(), getConfigurationReadiness()]);
      setStations(stationData);
      setReadiness(readinessData);
      setForm(stationData.latest?.settings ?? stationData.current?.settings ?? emptyStations());
    } catch {
      setError("โหลดการตั้งค่าการปฏิบัติงานไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  async function refreshReadiness() {
    setError("");
    try {
      setReadiness(await getConfigurationReadiness());
    } catch {
      setError("อัปเดตความพร้อมไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง");
    }
  }

  useEffect(() => {
    let active = true;
    void Promise.all([getPreparationStations(), getConfigurationReadiness()]).then(([stationData, readinessData]) => {
      if (!active) return;
      setStations(stationData);
      setReadiness(readinessData);
      setForm(stationData.latest?.settings ?? stationData.current?.settings ?? emptyStations());
      setLoading(false);
    }).catch(() => {
      if (active) { setError("โหลดการตั้งค่าการปฏิบัติงานไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง"); setLoading(false); }
    });
    return () => { active = false; };
  }, []);

  function changeStation(key: "food" | "beverage", locale: "th" | "en", value: string) {
    const field = locale === "th" ? "displayNameTh" : "displayNameEn";
    setForm((previous) => ({
      stations: previous.stations.map((station) => station.key === key ? { ...station, [field]: value.trim() ? value : null } : station),
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stations) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await savePreparationStationsDraft(stations.latestRevision, form, session.csrfToken);
      await reload();
      setNotice(`บันทึกร่าง revision ${String(result.revision)} แล้ว`);
    } catch {
      setError("บันทึกร่างไม่ได้ ตรวจชื่อสถานีและ revision ล่าสุด");
    } finally { setBusy(false); }
  }

  async function transition(action: "verify" | "approve" | "publish") {
    if (!owner || !stations?.latest) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (action === "verify") await verifyPreparationStations(stations.latest.revision, session.csrfToken);
      else await transitionPreparationStations(stations.latest.revision, action, session.csrfToken);
      await reload();
      setNotice(action === "verify" ? "ตรวจสอบข้อมูล revision แล้ว" : action === "approve" ? "ตรวจทาน revision แล้ว"
        : localDevelopment ? "เผยแพร่ revision ในสภาพแวดล้อมสังเคราะห์แล้ว" : "เผยแพร่ revision ในพื้นที่ staging ส่วนตัวแล้ว");
    } catch {
      setError("เปลี่ยนสถานะไม่ได้ ตรวจชื่อสถานีและ revision ล่าสุด");
    } finally { setBusy(false); }
  }

  return <section className="admin-view admin-configuration-management">
    <header className="admin-page-heading">
      <p className="admin-kicker">การตั้งค่าระบบ · {owner ? "เจ้าของ" : "ผู้จัดการ"}</p>
      <h2>ความพร้อมและสถานีปฏิบัติงาน</h2>
      <p>สถานะอ่านจากแหล่งข้อมูลที่บันทึกไว้ของแต่ละหมวด หมวดที่ยังไม่เชื่อมจะแสดงว่ายังไม่ได้กำหนด ข้อมูลธุรกิจที่ยังไม่ยืนยันจะยังว่าง และหน้านี้ไม่แสดงค่าความลับ</p>
    </header>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {loading || !readiness || !stations ? <p className="admin-inline-loading" role="status">กำลังโหลดสถานะการตั้งค่า…</p> : <>
      {owner && <OwnerSetupResume readiness={readiness} onNavigate={onNavigate} onRefresh={() => { void refreshReadiness(); }} />}
      <section className="admin-configuration-panel" aria-labelledby="configuration-readiness-heading">
        <div className="admin-configuration-panel__heading">
          <div><p className="admin-kicker">ข้อกำหนด v0.2.0</p><h2 id="configuration-readiness-heading">สถานะการตั้งค่า 15 หมวด</h2></div>
          <span className="admin-synthetic-tag">{readiness.configuration.environment === "synthetic" ? "ข้อมูลสังเคราะห์ · local only" : readiness.configuration.environment}</span>
        </div>
        <div className="admin-configuration-grid">
          {(Object.entries(readiness.configuration.categories) as [keyof typeof readiness.configuration.categories, typeof readiness.configuration.categories[keyof typeof readiness.configuration.categories]][]).map(([key, value]) => (
            <article className="admin-configuration-card" key={key}>
              <h3>{categoryLabels[key]}</h3>
              <p className={`admin-configuration-status status-${value.status}`}><span>{statusLabels[value.status]}</span></p>
              {key === "brand-media-website" && <small>อ้างอิงหน้าภาษาไทยที่เผยแพร่ใน CMS เท่านั้น; ไม่ใช่การอนุมัติเนื้อหาจากเจ้าของ</small>}
              {key === "business-identity" && <small>สถานะครบเมื่อกำหนดชื่อธุรกิจและสถานะเวลาเปิด-ปิดครบทั้ง 7 วัน</small>}
              {key === "privacy-lifecycle" && <small>{localDevelopment ? "อ้างอิงนโยบายสังเคราะห์ใน local เท่านั้น ไม่ใช่การอนุมัติจากเจ้าของหรือคำแนะนำทางกฎหมาย" : "สถานะจริงยังรอการอนุมัตินโยบาย กฎหมาย และการเปิดใช้ retention"}</small>}
              {key === "employees-permissions" && <small>แสดงเฉพาะสถานะทะเบียนพนักงานและเมทริกซ์สิทธิ์ ไม่แสดงข้อมูลส่วนบุคคล</small>}
              {key === "billing-settlement-evidence" && <small>โอน/PromptPay ต้องมีปลายทาง; readiness คงรอตรวจสอบจนมีหลักฐานยืนยันอิสระ. VAT ที่ไม่ทราบไม่ขัดขวางข้อมูลร้านและใบเสร็จยังเป็นเอกสารธรรมดา</small>}
              {key === "zones-tables-dining" && <small>{localDevelopment ? "สถานะอ้างอิงโซนและโต๊ะสังเคราะห์ที่เปิดใช้งาน" : "สถานะจะพร้อมเมื่อมีโซนและโต๊ะจริงที่ผ่าน protected configuration; ยังไม่เปิดใช้การปฏิบัติงานจริง"}</small>}
              {key === "preparation-delivery-cleaning" && <small>ต้องมีชื่อสถานีอาหารและเครื่องดื่ม พร้อมนโยบายน้ำแข็งและบรรจุภัณฑ์ที่ระบุแล้ว</small>}
              {key === "qr-orders-service" && <small>{localDevelopment ? "อ้างอิงเมนูสังเคราะห์ที่สั่งได้ทั้งอาหารและเครื่องดื่มครบภาษาไทย/อังกฤษ พร้อม QR โต๊ะ; ยังไม่ใช่การอนุมัติเปิดใช้จริง" : "สถานะอ้างอิงเฉพาะเมนูจริงที่เผยแพร่และการตั้งค่า QR; protected ordering ยังไม่เปิดใช้จริง"}</small>}
              {key === "reservations-events" && <small>สถานะอ้างอิงนโยบายการจองและนโยบายมัดจำงานเลี้ยงที่บันทึกไว้; ทั้งสองส่วนต้องพร้อมก่อนจึงจะแสดงความพร้อม</small>}
              {key === "governance" && <small>{localDevelopment ? "อ่านจาก revision สังเคราะห์ที่เผยแพร่พร้อม audit โดย owner; ไม่ใช่การอนุมัตินโยบายจริงหรือกฎหมาย" : "อ่านจาก revision จริงและ audit ใน protected runtime; ไม่แทนการอนุมัติทางกฎหมายหรือ production"}</small>}
              {key === "identity-security-access" && <small>ยืนยันอีเมลไม่ใช่ MFA; การเปิดใช้ตัวตนและการตรวจความปลอดภัยเป็น gate ภายนอก โดย authenticator-app MFA ถูกเลื่อนตามการตัดสินใจของเจ้าของ</small>}
              {key === "dashboards-ipad-cms" && <small>อ่านจาก revision CMS ที่บันทึกไว้; การยอมรับอุปกรณ์ iPad จริงยังรอการตรวจที่ร้าน</small>}
              {key === "marketing-bi" && <small>{localDevelopment ? "ต้องมีแคมเปญสังเคราะห์ที่กำลังทำงาน, analytics สังเคราะห์ และ daily metric ที่ owner อนุมัติ; ไม่ยืนยันผลธุรกิจจริง" : "แสดงสถานะจากข้อมูล actual ที่เชื่อมแล้วเท่านั้น; synthetic analytics ไม่ถูกรวมเป็นข้อมูลธุรกิจจริง"}</small>}
              {key === "infrastructure-integrations" && <small>{localDevelopment ? "ตรวจพบ D1 และ R2 local bindings เท่านั้น; ไม่ทดสอบการเชื่อมต่อภายนอก และ Resend/LINE ยังปิดการส่งจริง" : "ตรวจสถานะ bindings ใน protected runtime; ไม่ยืนยันการเชื่อมต่อผู้ให้บริการ และ Resend/LINE ยังปิดการส่งจริง"}</small>}
              {key === "backup-continuity-handover" && <small>การกู้คืนในเครื่องไม่ยืนยัน encrypted backup/restore ของผู้ให้บริการ; ต้องทดสอบและอนุมัติจากภายนอกก่อนเปิดใช้จริง</small>}
              {key === "backup-continuity-handover" && <small>ยังไม่มีหลักฐานสำรอง/กู้คืนจากผู้ให้บริการที่บันทึกในระบบ; การทดสอบ local ไม่ยืนยัน RPO/RTO</small>}
              <small>{value.revision === null
                ? ["reservations-events", "preparation-delivery-cleaning"].includes(key)
                  ? value.status === "missing" ? "ยังมีข้อมูลที่ต้องกำหนด" : "อ้างอิงหลาย revision"
                  : key === "infrastructure-integrations" && value.status === "configured" ? "ตรวจพบ D1 และ R2 local bindings"
                    : key === "brand-media-website" && value.status === "configured" ? "อ่านจากหน้าที่เผยแพร่ ไม่ใช่ revision การตั้งค่าเดียว"
                    : "ยังไม่มี revision"
                : `revision ${value.revision}`}{value.lastVerifiedAt ? ` · ${new Date(value.lastVerifiedAt).toLocaleDateString("th-TH")}` : ""}</small>
            </article>
          ))}
        </div>
        <div className="admin-provider-readiness">
          <h3>สถานะตัวเชื่อมต่อ</h3>
          <p>Resend adapter รองรับ account verification, reservation email และ internal privacy/system notification outbox. เหตุ critical ต้องบันทึกจาก evidence reference ที่ owner/manager ตรวจสอบแล้ว; ยังไม่มี automatic provider monitoring. LINE ใช้ RMS outbox ในสภาพแวดล้อมพัฒนา. สถานะนี้ตรวจเพียง runtime bindings และ flag โดยไม่เปิดเผย credential หรือทดสอบการเชื่อมต่อ; live delivery ยังปิดไว้จนกว่าจะมีการอนุมัติและ verified reply-to/application URL. ให้ผู้ดูแลที่ได้รับอนุญาตจัดการ credential ใน managed secret store เท่านั้น</p>
          <ul>{readiness.providers.map((provider) => (
            <li key={provider.provider}>
              <strong>{provider.provider === "resend" ? "Resend" : "LINE"}</strong>
              <span>Adapter: {provider.adapterStatus === "installed" ? "ติดตั้งในแอปแล้ว" : "ไม่มี"}</span>
              <span>{providerLabels[provider.status]}</span>
              <a href={provider.setupUrl} target="_blank" rel="noreferrer" aria-label={`เปิดแดชบอร์ด ${provider.provider === "resend" ? "Resend" : "LINE"}`}>
                {provider.provider === "resend" ? "เปิดโดเมนและผู้ส่งใน Resend" : "เปิด LINE Developers Console"}
              </a>
            </li>
          ))}</ul>
        </div>
      </section>

      <section className="admin-configuration-panel" aria-labelledby="preparation-stations-heading">
        <div className="admin-configuration-panel__heading">
          <div><p className="admin-kicker">CFG-001 · revisioned configuration</p><h2 id="preparation-stations-heading">ชื่อสถานีเตรียมอาหาร</h2></div>
          <span>เผยแพร่แล้ว: {stations.current ? `revision ${stations.current.revision}` : "ยังไม่มี"} · ล่าสุด: {stations.latest ? `revision ${stations.latest.revision} · ${stations.latest.state}` : "ยังไม่มี"}</span>
        </div>
        <p>กำหนดชื่อสถานีครัวและเครื่องดื่มเมื่อยืนยันข้อมูลแล้ว เว้นช่องว่างไว้ได้ ระบบไม่ใส่ชื่อร้านหรือสถานีแทนผู้ใช้</p>
        <form className="admin-settings-form" onSubmit={(event) => void save(event)}>
          {form.stations.map((station) => <fieldset key={station.key}>
            <legend>{station.key === "food" ? "สถานีครัว" : "สถานีเครื่องดื่ม"}</legend>
            <div className="admin-form-grid">
              <label><span>{station.key === "food" ? "ชื่อสถานีครัว ภาษาไทย" : "ชื่อสถานีเครื่องดื่ม ภาษาไทย"}</span><input maxLength={100} value={station.displayNameTh ?? ""} onChange={(event) => changeStation(station.key, "th", event.target.value)} /></label>
              <label><span>{station.key === "food" ? "ชื่อสถานีครัว ภาษาอังกฤษ" : "ชื่อสถานีเครื่องดื่ม ภาษาอังกฤษ"}</span><input maxLength={100} value={station.displayNameEn ?? ""} onChange={(event) => changeStation(station.key, "en", event.target.value)} /></label>
            </div>
          </fieldset>)}
          <div className="admin-form-actions">
            <button className="admin-primary-button" type="submit" disabled={busy}>{busy ? "กำลังบันทึก…" : "บันทึกร่างสถานี"}</button>
            {owner && stations.latest?.state === "draft" && (readiness.configuration.categories["preparation-delivery-cleaning"].status === "configured" || readiness.configuration.categories["preparation-delivery-cleaning"].status === "pending_verification") && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("verify")}>ตรวจสอบข้อมูลใน revision</button>}
            {owner && stations.latest?.state === "draft" && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("approve")}>ตรวจทาน revision</button>}
            {owner && stations.latest?.state === "approved" && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("publish")}>{localDevelopment ? "เผยแพร่ในเครื่อง" : "เผยแพร่ใน staging ส่วนตัว"}</button>}
          </div>
        </form>
      </section>
    </>}
  </section>;
}

function OwnerSetupResume({ readiness, onNavigate, onRefresh }: { readiness: AdminConfigurationReadiness; onNavigate?: (section: string) => void; onRefresh: () => void }) {
  const complete = new Set(["configured", "verified", "approved"]);
  const externalOnly = new Set<keyof AdminConfigurationReadiness["configuration"]["categories"]>([
    "identity-security-access", "backup-continuity-handover",
  ]);
  const completed = setupSteps.filter(({ category }) => complete.has(readiness.configuration.categories[category].status)).length;
  const ownerSteps = setupSteps.filter(({ category }) => !externalOnly.has(category));
  const next = ownerSteps.find(({ category }) => !complete.has(readiness.configuration.categories[category].status));
  const nextStatus = next ? readiness.configuration.categories[next.category].status : null;
  const unresolvedIsExternal = nextStatus === "externally_blocked";
  return <section className="admin-configuration-panel admin-owner-setup" aria-labelledby="owner-setup-heading">
    <div className="admin-configuration-panel__heading"><div><p className="admin-kicker">เจ้าของร้าน · ตั้งค่าต่อได้ทุกครั้งที่กลับมา</p><h2 id="owner-setup-heading">ตั้งค่าร้านบน iPad</h2></div><span>{completed} / {setupSteps.length} หมวดพร้อมตามข้อมูลที่บันทึก</span></div>
    <p>รายการนี้อ่านจาก revision และ readiness จริง ไม่สร้างชุดตั้งค่าแยก; บันทึกแต่ละหน้าตามปกติ แล้วกลับมาที่ Settings เพื่อทำต่อได้ทุกเมื่อ</p>
    <progress aria-label="ความคืบหน้าการตั้งค่าร้าน" max={setupSteps.length} value={completed} />
    <button className="admin-secondary-button" type="button" onClick={onRefresh}>อัปเดตความคืบหน้าจากข้อมูลที่บันทึก</button>
    {next ? <div className="admin-owner-setup__next">
      <div><strong>ขั้นถัดไป: {categoryLabels[next.category]}</strong><small>สถานะ: {statusLabels[nextStatus!]}. {unresolvedIsExternal ? "บางส่วนต้องรอการยืนยันจากเจ้าของหรือผู้ให้บริการภายนอก; หน้าจอนี้จะไม่เปลี่ยนสถานะให้เอง." : "บันทึกผ่านหน้าที่เชื่อมไว้ แล้วระบบจะคำนวณความคืบหน้าใหม่."}</small></div>
      {onNavigate && <button className="admin-secondary-button" type="button" onClick={() => onNavigate(next.section)}>{next.section === "Settings" ? "ทำต่อในหน้านี้" : `เปิด ${next.section}`}</button>}
    </div> : <p role="status">ทุกขั้นที่แก้ไขได้ใน CMS มีข้อมูลพร้อมแล้ว; การยืนยันภายนอกยังแสดงแยกตามสถานะด้านล่าง</p>}
    <ol className="admin-owner-setup__steps" aria-label="ขั้นตอนตั้งค่าร้าน 15 หมวด">
      {setupSteps.map(({ category, section }, index) => {
        const status = readiness.configuration.categories[category].status;
        const external = externalOnly.has(category) || status === "externally_blocked";
        const providers = category === "infrastructure-integrations" ? readiness.providers : [];
        return <li key={category} data-category={category}>
          <span className="admin-owner-setup__step-number" aria-hidden="true">{index + 1}</span>
          <div className="admin-owner-setup__step-content">
            <div className="admin-owner-setup__step-heading"><strong>{categoryLabels[category]}</strong><span className={`admin-configuration-status status-${status}`}>{statusLabels[status]}</span></div>
            {external && <small className="admin-owner-setup__external">ต้องดำเนินการหรือรอหลักฐานจากภายนอก; สถานะจะไม่เปลี่ยนจนกว่าจะมีข้อมูลยืนยัน</small>}
            <div className="admin-owner-setup__step-actions">
              {onNavigate && <button className="admin-secondary-button" type="button" onClick={() => onNavigate(section)}>{section === "Settings" ? "เปิด Settings" : `เปิด ${section}`}</button>}
              {providers.map((provider) => <a key={provider.provider} href={provider.setupUrl} target="_blank" rel="noreferrer">
                {provider.provider === "resend" ? "แดชบอร์ด Resend" : "LINE Developers Console"} · ภายนอก
              </a>)}
            </div>
          </div>
        </li>;
      })}
    </ol>
    <small>ผู้ให้บริการและการกู้คืนต้องตั้งค่าหรือทดสอบในระบบภายนอก; ลิงก์แดชบอร์ดจะเปิดแยกต่างหากและไม่แสดง credential</small>
  </section>;
}

function emptyStations(): PreparationStationsSettings {
  return { stations: [
    { key: "food", displayNameTh: null, displayNameEn: null },
    { key: "beverage", displayNameTh: null, displayNameEn: null },
  ] };
}
