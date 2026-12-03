import { useState, type FormEvent } from "react";
import type { AdminSession } from "../../packages/contracts/src";
import { createEmployeePinSession, createProtectedEmployeePinSession, setupEmployeePin } from "../client/admin-api";
import { PublicApiError } from "../client/public-api";
import "./employee-pin.css";

type Mode = "sign_in" | "setup";

export function EmployeePinSignIn({ onAuthenticated, protectedIdentity = false }: {
  onAuthenticated: (session: AdminSession) => void;
  protectedIdentity?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("sign_in");
  const [employeeId, setEmployeeId] = useState("");
  const [pin, setPin] = useState("");
  const [initialPin, setInitialPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = mode === "sign_in"
        ? await (protectedIdentity
          ? createProtectedEmployeePinSession(employeeId.trim().toUpperCase(), pin)
          : createEmployeePinSession(employeeId.trim().toUpperCase(), pin))
        : await setupEmployeePin({
          employeeId: employeeId.trim().toUpperCase(),
          initialPin,
          pin,
          pinConfirmation: confirmation,
        });
      onAuthenticated(session);
    } catch (cause) {
      if (cause instanceof PublicApiError && [410, 422, 429].includes(cause.status)) setError(cause.message);
      else setError(mode === "setup"
        ? "ยืนยันรหัสพนักงานหรือ PIN ไม่สำเร็จ หากหมดเวลาตั้งค่า ให้ติดต่อผู้จัดการที่ได้รับอนุญาต"
        : "รหัสพนักงานหรือ PIN ไม่ถูกต้อง หรือบัญชีถูกระงับ");
    } finally {
      setBusy(false);
    }
  }

  return <section className="employee-pin-card" aria-labelledby="employee-pin-title">
    <div className="employee-pin-card__heading">
      <div><p className="employee-pin-card__eyebrow">{protectedIdentity ? "PROTECTED EMPLOYEE ACCESS" : "LOCAL · SYNTHETIC EMPLOYEE ACCESS"}</p><h2 id="employee-pin-title">เข้าสู่ระบบพนักงาน</h2></div>
      {!protectedIdentity && <div className="employee-pin-card__tabs" aria-label="วิธีเข้าสู่ระบบ">
        <button type="button" aria-pressed={mode === "sign_in"} onClick={() => { setMode("sign_in"); setPin(""); setInitialPin(""); setConfirmation(""); setError(""); }}>เข้าสู่ระบบ</button>
        <button type="button" aria-pressed={mode === "setup"} onClick={() => { setMode("setup"); setPin(""); setInitialPin(""); setConfirmation(""); setError(""); }}>ตั้ง PIN ครั้งแรก</button>
      </div>}
    </div>
    <p className="employee-pin-card__note">{protectedIdentity
      ? "ใช้รหัสพนักงานและ PIN ที่ผู้จัดการตั้งค่าไว้ บัญชีที่ยังไม่เปิดใช้งานหรือถูกระงับจะเข้าสู่ระบบไม่ได้"
      : "ใช้ได้เฉพาะบัญชีสังเคราะห์ในเครื่องพัฒนา พนักงานลงทะเบียนเองไม่ได้"}</p>
    <form className="employee-pin-form" onSubmit={(event) => void submit(event)}>
      <label>รหัสพนักงาน
        <input value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} autoComplete="username" maxLength={12} required />
      </label>
      {mode === "setup" && <label>PIN เริ่มต้น
        <input type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={initialPin} onChange={(event) => setInitialPin(event.target.value)} required />
      </label>}
      <label>{mode === "setup" ? "เลือก PIN ส่วนตัว 6 หลัก" : "PIN 6 หลัก"}
        <input type="password" inputMode="numeric" autoComplete={mode === "setup" ? "new-password" : "current-password"}
          pattern="[0-9]{6}" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value)} required />
      </label>
      {mode === "setup" && <label>ยืนยัน PIN อีกครั้ง
        <input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6}
          value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
      </label>}
      {error && <p className="employee-pin-card__error" role="alert">{error}</p>}
      {mode === "setup" && <p className="employee-pin-card__note">รหัสเริ่มต้นคือ 000000 และหน้าต่างตั้งค่ามีอายุหนึ่งวัน หลังครบห้าครั้งที่กรอกผิดจะพักห้านาที</p>}
      <button className="employee-pin-card__submit" type="submit" disabled={busy}>
        {busy ? "กำลังตรวจสอบ…" : mode === "setup" ? "ตั้งค่าและเข้าสู่ระบบ" : "เข้าสู่ระบบ"}
      </button>
    </form>
  </section>;
}
