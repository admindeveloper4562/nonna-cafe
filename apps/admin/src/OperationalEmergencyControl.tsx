import { useEffect, useState } from "react";
import {
  OperationalEmergencyReasonSchema,
  type AdminSession,
  type EmergencySuspendedModule,
  type OperationalEmergencyState,
} from "../../../packages/contracts/src";
import { getOperationalEmergency, setOperationalEmergency } from "../../../src/client/business-settings-api";
import { isLocalDevelopmentBrowser } from "../../../src/client/admin-api";

const modules = [
  ["reservations", "รับการจองใหม่"],
  ["guest_ordering", "เริ่มเซสชัน QR / รับออร์เดอร์ใหม่จากแขก"],
  ["staff_ordering", "รับออร์เดอร์ใหม่จากพนักงาน"],
  ["billing", "สร้างบิลใหม่"],
  ["service_day", "เปิดวันบริการใหม่"],
] as const satisfies ReadonlyArray<readonly [EmergencySuspendedModule, string]>;

type ReasonCode = NonNullable<OperationalEmergencyState["reasonCode"]>;

const reasonLabels: Record<ReasonCode, string> = {
  safety_incident: "เหตุด้านความปลอดภัย",
  provider_unavailable: "ผู้ให้บริการภายนอกขัดข้อง",
  operational_capacity: "ความพร้อมของร้าน",
  other: "เหตุผลอื่นที่ตรวจสอบแล้ว",
};

export function OperationalEmergencyControl({ session }: { session: AdminSession }) {
  const localDevelopment = isLocalDevelopmentBrowser();
  const owner = session.user.role === "owner";
  const canWrite = session.capabilities.includes("settings:write") || session.capabilities.includes("*");
  const [state, setState] = useState<OperationalEmergencyState | null>(null);
  const [selected, setSelected] = useState<EmergencySuspendedModule[]>([]);
  const [reasonCode, setReasonCode] = useState<ReasonCode>("operational_capacity");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void getOperationalEmergency(localDevelopment).then((value) => {
      if (!active) return;
      setState(value);
      setSelected(value.suspendedModules);
      if (value.reasonCode) setReasonCode(value.reasonCode);
    }).catch(() => {
      if (active) setError("โหลดสถานะการระงับการทำงานไม่ได้ กรุณาตรวจสิทธิ์และลองใหม่");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [localDevelopment]);

  function toggle(module: EmergencySuspendedModule) {
    if (!localDevelopment && !owner && state?.suspendedModules.includes(module)) return;
    setSelected((current) => current.includes(module)
      ? current.filter((item) => item !== module)
      : [...current, module]);
  }

  async function save() {
    if (!state || busy || !canWrite) return;
    if (!localDevelopment && !state.configured && !owner) return;
    const removesSuspension = state.suspendedModules.some((module) => !selected.includes(module));
    if (!localDevelopment && !owner && removesSuspension) return;
    const action = selected.length === 0 ? "เปิดการรับงานใหม่" : "ระงับการรับงานใหม่";
    const confirmation = selected.length === 0
      ? "เปิดการรับงานประเภทที่เลือกไว้อีกครั้งหรือไม่? งานและข้อมูลเดิมจะคงอยู่"
      : `บันทึกเหตุฉุกเฉินและหยุดรับงานใหม่ใน ${selected.length} ประเภทหรือไม่? งานเดิมจะยังอ่าน ตรวจสอบ และดำเนินการต่อได้`;
    if (!window.confirm(confirmation)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const next = await setOperationalEmergency(localDevelopment, {
        expectedRevision: state.revision,
        suspendedModules: selected,
        reasonCode: selected.length ? OperationalEmergencyReasonSchema.parse(reasonCode) : null,
      }, session.csrfToken);
      setState(next);
      setSelected(next.suspendedModules);
      setNotice(!state.configured ? "เริ่มใช้การควบคุมความปลอดภัยแล้ว"
        : next.suspendedModules.length ? `${action}แล้ว` : "เปิดการรับงานใหม่แล้ว");
    } catch {
      setError("บันทึกไม่ได้ สถานะอาจเปลี่ยนจากบัญชีอื่น กรุณาโหลดหน้าใหม่แล้วตรวจสอบก่อนลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  const localText = localDevelopment ? "ข้อมูลสังเคราะห์ · local only" : "ข้อมูลจริง · owner/manager-protected runtime";
  return <section className="admin-panel admin-operational-emergency" aria-labelledby="operational-emergency-title">
    <div className="admin-configuration-panel__heading">
      <div><p className="admin-kicker">การควบคุมฉุกเฉิน · {localText}</p><h2 id="operational-emergency-title">หยุดรับงานใหม่อย่างปลอดภัย</h2></div>
      {state && <span className={`admin-synthetic-tag${state.suspendedModules.length ? " is-suspended" : ""}`}>
        {!state.configured ? "ยังไม่ได้เริ่มต้น" : state.suspendedModules.length ? `ระงับ ${state.suspendedModules.length} ประเภท` : "ไม่มีรายการระงับ"} · revision {state.revision}
      </span>}
    </div>
    <p>หยุดเฉพาะการรับงานใหม่ที่เลือกไว้ งานเดิมยังอ่าน ตรวจสอบ ชำระเงิน ปิดวันบริการ หรือกู้คืนได้ตามสิทธิ์ ระบบไม่ลบหรือเปลี่ยนรายการเดิม และบันทึกการเปลี่ยนแปลงพร้อมผู้ดำเนินการ</p>
    {state && !state.configured && state.suspendedModules.includes("guest_ordering") &&
      <p className="admin-form-warning">สถานะหยุด QR เดิมยังถูกเก็บไว้ การรับงานใหม่ทุกประเภทจะยังปิดจนกว่าเจ้าของจะเริ่มใช้การควบคุมฉุกเฉินร่วมนี้</p>}
    {!localDevelopment && <p className="admin-form-warning">การควบคุมนี้ไม่เปิดฟีเจอร์หรือผู้ให้บริการจริง การดำเนินงานยังขึ้นกับการอนุมัติและ runtime gates แยกต่างหาก</p>}
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {loading ? <p className="admin-inline-loading" role="status">กำลังอ่านสถานะการรับงาน…</p> : state ? <>
      <fieldset className="admin-emergency-options" disabled={!canWrite || busy}>
        <legend>ประเภทงานใหม่ที่หยุดรับชั่วคราว</legend>
        {modules.map(([module, label]) => <label key={module}>
          <input type="checkbox" checked={selected.includes(module)} disabled={!owner && !localDevelopment && state.suspendedModules.includes(module)}
            onChange={() => toggle(module)} />
          <span>{label}</span>
          {state.suspendedModules.includes(module) && <strong>หยุดอยู่</strong>}
        </label>)}
      </fieldset>
      {selected.length > 0 && <label className="admin-emergency-reason">เหตุผล
        <select value={reasonCode} onChange={(event) => setReasonCode(OperationalEmergencyReasonSchema.parse(event.target.value))} disabled={!canWrite || busy}>
          {Object.entries(reasonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {canWrite && (state.configured || owner || localDevelopment)
        ? <button className={selected.length ? "admin-secondary-button" : "admin-primary-button"} type="button" onClick={() => void save()}
            disabled={busy || state.configured && [...selected].sort().join(",") === [...state.suspendedModules].sort().join(",")
              && (selected.length === 0 || reasonCode === state.reasonCode)}>
            {busy ? "กำลังบันทึก…" : !state.configured ? "เริ่มต้นการควบคุมโดยไม่ระงับงาน" : "บันทึกสถานะการรับงาน"}
          </button>
        : <p className="admin-form-warning">สถานะอ่านได้ แต่บัญชีนี้เปลี่ยนหรือเริ่มต้นการควบคุมไม่ได้</p>}
    </> : null}
  </section>;
}
