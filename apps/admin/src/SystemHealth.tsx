import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import { OperationalEmergencyControl } from "./OperationalEmergencyControl";
import {
  dispatchSystemNotification,
  getAdminRuntimeReadiness,
  getAdminSystemHealth,
  getSystemNotificationQueue,
  recordVerifiedSystemIncident,
  type AdminSystemHealth,
  type AdminRuntimeReadiness,
  type SystemNotificationQueue,
} from "../../../src/client/operations-api";

export function SystemHealth({ session }: { session: AdminSession }) {
  const canReadHealth = session.capabilities.includes("system:health:read") || session.capabilities.includes("*");
  const canReadRuntimeReadiness = session.user.role === "owner" && canReadHealth;
  const canManageOperationalSafety = (session.user.role === "owner" || session.user.role === "manager")
    && (session.capabilities.includes("settings:read") || session.capabilities.includes("*"));
  const canManageNotifications = session.capabilities.includes("rms:notifications:manage")
    || session.capabilities.includes("system:health:read") || session.capabilities.includes("*");
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [runtime, setRuntime] = useState<AdminRuntimeReadiness | null>(null);
  const [queue, setQueue] = useState<SystemNotificationQueue | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [classification, setClassification] = useState<"backup_failure" | "recovery_failure" | "critical_operational">("backup_failure");
  const [evidenceReference, setEvidenceReference] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    const [healthResult, queueResult, runtimeResult] = await Promise.allSettled([
      canReadHealth ? getAdminSystemHealth() : Promise.resolve(null),
      canManageNotifications ? getSystemNotificationQueue() : Promise.resolve(null),
      canReadRuntimeReadiness ? getAdminRuntimeReadiness() : Promise.resolve(null),
    ]);
    const errors: string[] = [];
    if (healthResult.status === "fulfilled") setHealth(healthResult.value);
    else { setHealth(null); errors.push("อ่านข้อมูลสุขภาพระบบไม่ได้"); }
    if (queueResult.status === "fulfilled") setQueue(queueResult.value);
    else { setQueue(null); errors.push("อ่านคิวแจ้งเตือนไม่ได้"); }
    if (runtimeResult.status === "fulfilled") setRuntime(runtimeResult.value);
    else { setRuntime(null); errors.push("อ่านความพร้อมการทำงานไม่ได้"); }
    if (errors.length) setError(`${errors.join(" และ ")} กรุณาตรวจสิทธิ์แล้วลองอีกครั้ง`);
    setLoading(false);
  }, [canReadHealth, canManageNotifications, canReadRuntimeReadiness]);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      canReadHealth ? getAdminSystemHealth() : Promise.resolve(null),
      canManageNotifications ? getSystemNotificationQueue() : Promise.resolve(null),
      canReadRuntimeReadiness ? getAdminRuntimeReadiness() : Promise.resolve(null),
    ]).then(([healthResult, queueResult, runtimeResult]) => {
      if (!active) return;
      const errors: string[] = [];
      if (healthResult.status === "fulfilled") setHealth(healthResult.value);
      else { setHealth(null); errors.push("อ่านข้อมูลสุขภาพระบบไม่ได้"); }
      if (queueResult.status === "fulfilled") setQueue(queueResult.value);
      else { setQueue(null); errors.push("อ่านคิวแจ้งเตือนไม่ได้"); }
      if (runtimeResult.status === "fulfilled") setRuntime(runtimeResult.value);
      else { setRuntime(null); errors.push("อ่านความพร้อมการทำงานไม่ได้"); }
      if (errors.length) setError(`${errors.join(" และ ")} กรุณาตรวจสิทธิ์แล้วลองอีกครั้ง`);
      setLoading(false);
    });
    return () => { active = false; };
  }, [canReadHealth, canManageNotifications, canReadRuntimeReadiness]);

  async function dispatch(item: SystemNotificationQueue["items"][number]) {
    setBusyId(item.id);
    setError("");
    try {
      await dispatchSystemNotification(item.id, item.revision, session.csrfToken);
      setQueue(await getSystemNotificationQueue());
    } catch { setError("ไม่สามารถส่งหรือบันทึกสถานะการแจ้งเตือนได้"); }
    finally { setBusyId(""); }
  }

  async function recordIncident(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyId("incident");
    setError("");
    try {
      await recordVerifiedSystemIncident({ classification, evidenceReference: evidenceReference.trim() }, session.csrfToken);
      setEvidenceReference("");
      setQueue(await getSystemNotificationQueue());
    } catch { setError("ไม่สามารถบันทึกเหตุการณ์ได้ กรุณาตรวจรหัสหลักฐานและลองอีกครั้ง"); }
    finally { setBusyId(""); }
  }

  const targetIncidentId = new URLSearchParams(window.location.search).get("incident");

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
    {runtime && <section className="admin-panel admin-health-panel" aria-labelledby="runtime-readiness-title">
      <h2 id="runtime-readiness-title">ความพร้อมและการเปิดใช้งานโมดูล</h2>
      <p>{runtime.environment} · {runtime.lifecycle} · data: {runtime.provenance} · resource scope: {runtime.resourceScope} · {runtime.state}</p>
      <ul>
        <li><span>Protected authentication</span><strong>{runtime.activation.protectedAuth ? "authorized by runtime" : "disabled"}</strong></li>
        <li><span>Owner configuration access</span><strong>{runtime.activation.ownerAccess ? "authorized by runtime" : "not authorized"}</strong></li>
        <li><span>Production operation</span><strong>{runtime.activation.productionOperation ? "authorized by runtime" : "not authorized"}</strong></li>
        <li><span>Public content</span><strong>{runtime.activation.publicContent ? "enabled by runtime" : "unpublished"}</strong></li>
      </ul>
      <h3>Storage bindings</h3>
      <ul>{Object.entries(runtime.bindings).map(([name, state]) => <li key={name}><span>{name}</span><strong>{state}</strong></li>)}</ul>
      <h3>Secret and provider configuration</h3>
      <ul>{Object.entries(runtime.secrets).map(([name, configured]) => <li key={name}><span>{name}</span><strong>{configured ? "configured" : "missing"}</strong></li>)}</ul>
      <ul>
        <li><span>Owner authentication email requested</span><strong>{runtime.providers.authEmail.deliveryRequested ? "yes" : "no"}</strong></li>
        <li><span>Owner authentication email delivery</span><strong>{runtime.providers.authEmail.liveDeliveryAuthorized ? "authorized" : "disabled"}</strong></li>
        <li><span>Resend live delivery</span><strong>{runtime.providers.resend.liveDeliveryAuthorized ? "authorized" : "disabled"}</strong></li>
        <li><span>LINE live delivery</span><strong>{runtime.providers.line.liveDeliveryAuthorized ? "authorized" : "disabled"}</strong></li>
        <li><span>System notification delivery requested</span><strong>{runtime.providers.systemNotifications.deliveryRequested ? "yes" : "no"}</strong></li>
        <li><span>System notification recipient</span><strong>{runtime.providers.systemNotifications.recipientConfigured ? "configured" : "missing"}</strong></li>
        <li><span>System notification application URL</span><strong>{runtime.providers.systemNotifications.applicationBaseUrlConfigured ? "configured" : "missing"}</strong></li>
        <li><span>System notification live delivery</span><strong>{runtime.providers.systemNotifications.liveDeliveryAuthorized ? "authorized" : "disabled"}</strong></li>
      </ul>
      {runtime.configuration && <>
        <h3>Restaurant setup evidence · {runtime.configuration.environment}</h3>
        <ul>{Object.entries(runtime.configuration.categories).map(([category, evidence]) => <li key={category}>
          <span>{configurationCategoryName[category] ?? category}</span><strong>{readinessStatusName[evidence.status]}</strong>
        </li>)}</ul>
      </>}
      <h3>Modules</h3>
      <ul className="runtime-module-list">{runtime.modules.map((module) => <li key={module.id} data-testid={`runtime-module-${module.id}`}>
        <span><strong>{module.title}</strong> · needs {module.configurationRequirements.join(", ")}
          <br /><small>Implementation: {module.implementationAvailability === "unassessed" ? "not assessed against feature inventory" : module.implementationAvailability === "source_present" ? "source present" : module.implementationAvailability.replaceAll("_", " ")}</small>
          <br /><small>Source evidence: {module.implementationEvidence.join(", ")}</small>
          <br /><small>Technical qualification: {module.qualification === "unverified" ? "not verified against exact candidate checks" : module.qualification}</small>
          <br /><small>Activation: requested {module.activation.requested ? "yes" : "no"} · authorized {module.activation.authorized ? "yes" : "no"} · effective {module.activation.effective ? "yes" : "no"}</small>
          {module.configurationReadiness.length > 0 && <><br /><small>Configuration evidence: {module.configurationReadiness.map(({ requirement, status }) => `${requirement} — ${readinessStatusName[status]}`).join("; ")}</small></>}
          {module.authorizationRequirements.length > 0 && <><br /><small>Server authorization: {module.authorizationRequirements.map(({ capability, roles, status, blockers, accessBoundary }) => `${capability} [${roles.join("/")}] — ${status}${blockers.length ? ` (${blockers.join(", ")})` : ""}; ${accessBoundary}`).join("; ")}</small></>}
          {module.blockers.length ? <><br /><small>Blockers: {module.blockers.join(", ")}</small></> : null}
        </span><strong>{module.state}</strong>
      </li>)}</ul>
      <p>Readiness shows configuration evidence only. Technical qualification must be checked against the exact candidate; it is never inferred from a runtime flag. This screen has no activation control. Owner approval, independent security review, provider verification and production release approval remain separate gates. Secret values and resource identifiers are never displayed.</p>
      {runtime.issues.length > 0 && <ul aria-label="Runtime blockers">{runtime.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
    </section>}
    {canManageOperationalSafety && <OperationalEmergencyControl session={session} />}
    {queue && <section className="admin-panel admin-health-panel" aria-labelledby="system-alerts-title">
      <h2 id="system-alerts-title">Internal privacy and system notifications</h2>
      <p>ผู้รับแบบ managed runtime: {queue.recipientConfigured ? "กำหนดแล้ว" : "ยังไม่กำหนด"}. การส่งจริง {queue.deliveryEnabled ? "เปิดตาม runtime settings" : "ปิดอยู่"}; domain verification เพียงอย่างเดียวไม่ส่งอีเมล</p>
      {queue.items.length === 0 ? <p>ยังไม่มี notification record</p> : <ul>
        {queue.items.map((item) => <li className={targetIncidentId && item.cmsPath.includes(targetIncidentId) ? "admin-notification-target" : undefined} key={item.id}>
          <span><strong>{item.classification.replaceAll("_", " ")}</strong><br />{item.reference} · {item.state} · {item.attempts}/{item.maxAttempts}<br />{new Date(item.occurredAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}{item.isSynthetic ? " · synthetic" : " · actual"}{item.errorCode ? ` · ${item.errorCode}` : ""}</span>
          <span><a href={item.cmsPath}>เปิดใน CMS</a>{queue.deliveryEnabled && ["pending", "retry"].includes(item.state) && <button className="admin-secondary-button" type="button" disabled={busyId === item.id || loading} onClick={() => void dispatch(item)}>{busyId === item.id ? "กำลังส่ง…" : "ส่ง / retry"}</button>}</span>
        </li>)}
      </ul>}
    </section>}
    {canManageNotifications && <section className="admin-panel admin-health-panel" aria-labelledby="incident-record-title">
      <h2 id="incident-record-title">บันทึกเหตุวิกฤตที่ตรวจสอบแล้ว</h2>
      <p>ใช้รหัสอ้างอิงของ run หรือ incident ที่ตรวจสอบแล้วเท่านั้น ระบบไม่บันทึกข้อความอิสระหรือข้อมูลส่วนบุคคล</p>
      <form className="admin-health-form" onSubmit={(event) => void recordIncident(event)}>
        <label>ประเภทเหตุ
          <select value={classification} onChange={(event) => setClassification(event.target.value as typeof classification)}>
            <option value="backup_failure">Backup failure</option><option value="recovery_failure">Recovery failure</option><option value="critical_operational">Critical operational condition</option>
          </select>
        </label>
        <label>Evidence reference
          <input value={evidenceReference} onChange={(event) => setEvidenceReference(event.target.value)} placeholder="gh-run:46837780107" pattern="(gh-run|backup-run|recovery-run|incident):[A-Za-z0-9._/-]{6,90}" required />
        </label>
        <button className="admin-primary-button" type="submit" disabled={busyId === "incident"}>{busyId === "incident" ? "กำลังบันทึก…" : "ยืนยันเหตุการณ์ที่ตรวจสอบแล้ว"}</button>
      </form>
    </section>}
  </section>;
}

function HealthCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="admin-panel"><p>{label}</p><strong>{value}</strong><small>{detail}</small></article>;
}

const featureName: Record<string, string> = { developmentAuth: "Development authentication", reservations: "Reservation intake", analytics: "Analytics collection", mediaPublishing: "Media publication" };
const configurationCategoryName: Record<string, string> = {
  governance: "Governance", "business-identity": "Restaurant identity", "privacy-lifecycle": "Privacy and retention",
  "brand-media-website": "Brand, media and website", "identity-security-access": "Owner identity and security",
  "employees-permissions": "Employees and permissions", "reservations-events": "Reservations and events",
  "zones-tables-dining": "Zones, tables and dining", "qr-orders-service": "QR ordering and service",
  "preparation-delivery-cleaning": "Preparation, delivery and cleaning", "billing-settlement-evidence": "Billing, settlement and evidence",
  "dashboards-ipad-cms": "Dashboards and iPad CMS", "marketing-bi": "Marketing and business intelligence",
  "infrastructure-integrations": "Infrastructure and integrations", "backup-continuity-handover": "Backup and continuity",
};
const readinessStatusName: Record<string, string> = {
  missing: "missing", configured: "configured", invalid: "invalid", pending_verification: "pending verification",
  verified: "verified", approved: "approved", externally_blocked: "externally blocked",
};
