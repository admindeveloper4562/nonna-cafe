import { useEffect, useState } from "react";
import type { AdminSession, ProtectedQrOrderingSuspension } from "../../../packages/contracts/src";
import {
  getProtectedQrOrderingSuspension,
  getQrOrderingSuspension,
  setProtectedQrOrderingSuspension,
  setQrOrderingSuspension,
} from "../../../src/client/business-settings-api";

type QrSafetyState = ProtectedQrOrderingSuspension;

export function QrOrderingEmergencyControl({ session, localDevelopment }: {
  session: AdminSession;
  localDevelopment: boolean;
}) {
  const owner = session.user.role === "owner";
  const canWrite = session.capabilities.includes("settings:write") || session.capabilities.includes("*");
  const [state, setState] = useState<QrSafetyState | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const load = localDevelopment
      ? getQrOrderingSuspension().then((value) => ({ ...value, configured: true }))
      : getProtectedQrOrderingSuspension();
    void load.then((value) => { if (active) setState(value); })
      .catch(() => { if (active) setError("โหลดสถานะการหยุด QR ไม่ได้ กรุณาตรวจสิทธิ์และลองใหม่"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [localDevelopment]);

  async function update(suspended: boolean) {
    if (!state || busy || !canWrite) return;
    if (!localDevelopment && !state.configured && !owner) return;
    if (!localDevelopment && state.configured && !owner && !suspended) return;
    const confirmation = suspended
      ? "หยุดการสั่งผ่าน QR สำหรับแขกทุกโต๊ะตอนนี้หรือไม่? การเข้าสู่ระบบ QR และคำขอของแขกจะถูกปิดไว้จนกว่าจะเปิดกลับ"
      : "เปิดการสั่งผ่าน QR สำหรับแขกทุกโต๊ะอีกครั้งหรือไม่?";
    if (!window.confirm(confirmation)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (localDevelopment) {
        const result = await setQrOrderingSuspension(suspended, state.revision, session.csrfToken);
        setState({ ...result, configured: true });
      } else {
        setState(await setProtectedQrOrderingSuspension(suspended, state.revision, session.csrfToken));
      }
      setNotice(!state.configured ? "บันทึกการตั้งค่าความปลอดภัย QR แล้ว"
        : suspended ? "หยุดการสั่งผ่าน QR สำหรับแขกแล้ว" : "เปิดการสั่งผ่าน QR สำหรับแขกแล้ว");
    } catch {
      setError("เปลี่ยนสถานะไม่ได้ สถานะอาจเปลี่ยนจากบัญชีอื่น กรุณาโหลดหน้าใหม่");
    } finally { setBusy(false); }
  }

  const heading = localDevelopment ? "ข้อมูลสังเคราะห์ · local only" : "การตั้งค่าจริง · protected runtime";
  return <section className="admin-configuration-panel" aria-labelledby="qr-ordering-suspension-heading">
    <div className="admin-configuration-panel__heading"><div><p className="admin-kicker">ควบคุมฉุกเฉิน · {heading}</p><h2 id="qr-ordering-suspension-heading">การสั่งผ่าน QR สำหรับแขก</h2></div>
      {state?.configured && state.suspended !== null && <span className={`admin-synthetic-tag${state.suspended ? " is-suspended" : ""}`}>{state.suspended ? "หยุดอยู่" : "เปิดอยู่"} · revision {state.revision}</span>}
      {state && !state.configured && <span className="admin-synthetic-tag is-suspended">ยังไม่ได้ตั้งค่า · ปิดไว้</span>}
    </div>
    <p>การหยุดนี้บล็อกการเข้าใช้ QR และคำสั่งหรือคำขอบริการจากแขกทุกโต๊ะ การหยุดไม่ลบเซสชัน ไม่เปลี่ยนสถานะโต๊ะ และไม่หยุดงานของพนักงาน</p>
    {!localDevelopment && <p className="admin-form-warning">การตั้งค่านี้ไม่เปิด feature flag หรือทำให้การสั่งจริงพร้อมใช้งาน การเปิดใช้ยังขึ้นกับการรับรองและการตั้งค่าแยกต่างหาก</p>}
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดสถานะ QR…</p> : state?.configured
      ? canWrite && (!state.suspended || owner || localDevelopment)
        ? <div className="admin-form-actions"><button className={state.suspended ? "admin-primary-button" : "admin-secondary-button"} type="button" disabled={busy}
            onClick={() => void update(!state.suspended)}>
            {busy ? "กำลังบันทึก…" : state.suspended ? "เปิด QR สำหรับแขกอีกครั้ง" : "หยุด QR สำหรับแขกฉุกเฉิน"}
          </button></div>
        : <p className="admin-form-warning">บัญชีนี้ดูสถานะได้ แต่ไม่มีสิทธิ์เปลี่ยนสถานะนี้</p>
      : state && !localDevelopment
        ? owner
          ? <div className="admin-form-actions">
              <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void update(true)}>
                {busy ? "กำลังบันทึก…" : "ตั้งค่าเริ่มต้นโดยหยุด QR"}
              </button>
              <button className="admin-primary-button" type="button" disabled={busy} onClick={() => void update(false)}>
                {busy ? "กำลังบันทึก…" : "ตั้งค่าเริ่มต้นและอนุญาต QR"}
              </button>
            </div>
          : <p className="admin-form-warning">ยังไม่มีการตั้งค่าจริงของ QR; มีเพียงเจ้าของเท่านั้นที่เริ่มต้นได้</p>
        : <p className="admin-form-warning" role="status">สถานะ QR ยังไม่ได้รับการยืนยัน</p>}
  </section>;
}
