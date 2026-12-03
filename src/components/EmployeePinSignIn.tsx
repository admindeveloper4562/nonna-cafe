import { useState, type FormEvent } from "react";
import type { AdminSession } from "../../packages/contracts/src";
import {
  completeProtectedEmailVerification,
  createEmployeePinSession,
  createProtectedEmployeePinSession,
  requestProtectedManagerEmailVerification,
  setupEmployeePin,
  setupProtectedEmployeePin,
} from "../client/admin-api";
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
  const [setupCode, setSetupCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [managerVerificationRequired, setManagerVerificationRequired] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationRequested, setVerificationRequested] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "sign_in") {
        const session = protectedIdentity
          ? createProtectedEmployeePinSession(employeeId.trim().toUpperCase(), pin)
          : createEmployeePinSession(employeeId.trim().toUpperCase(), pin);
        onAuthenticated(await session);
      } else if (protectedIdentity) {
        const result = await setupProtectedEmployeePin({
          employeeId: employeeId.trim().toUpperCase(), setupCode: setupCode.trim().toLowerCase(), pin, pinConfirmation: confirmation,
        });
        setSetupCode(""); setPin(""); setConfirmation(""); setMode("sign_in");
        setManagerVerificationRequired(result.emailVerificationRequired);
        setVerificationRequested(false); setVerificationCode("");
        setNotice(result.emailVerificationRequired
          ? "บันทึก PIN แล้ว ผู้จัดการต้องยืนยัน recovery email ก่อนเข้าสู่ระบบ"
          : "บันทึก PIN แล้ว เข้าสู่ระบบด้วยรหัสพนักงานและ PIN ใหม่ได้เลย");
      } else {
        const session = await setupEmployeePin({
          employeeId: employeeId.trim().toUpperCase(),
          initialPin,
          pin,
          pinConfirmation: confirmation,
        });
        onAuthenticated(session);
      }
    } catch (cause) {
      if (cause instanceof PublicApiError && [410, 422, 429].includes(cause.status)) setError(cause.message);
      else setError(mode === "setup"
        ? "ยืนยันรหัสพนักงานหรือ PIN ไม่สำเร็จ หากหมดเวลาตั้งค่า ให้ติดต่อผู้จัดการที่ได้รับอนุญาต"
        : "รหัสพนักงานหรือ PIN ไม่ถูกต้อง หรือบัญชีถูกระงับ");
    } finally {
      setBusy(false);
    }
  }

  async function requestManagerVerification() {
    setBusy(true); setError(""); setNotice("");
    try {
      await requestProtectedManagerEmailVerification(employeeId.trim().toUpperCase());
      setVerificationRequested(true);
      setNotice("หากผู้ให้บริการอีเมลเปิดใช้งาน รหัสยืนยันจะส่งไปยัง recovery email ที่ลงทะเบียนไว้; ผู้จัดการยังเข้าสู่ระบบไม่ได้จนกว่าจะยืนยันสำเร็จ");
    } catch {
      setError("ขอรหัสยืนยันไม่ได้ โปรดลองอีกครั้งเมื่อผู้ให้บริการอีเมลพร้อมใช้งาน");
    } finally { setBusy(false); }
  }

  async function completeManagerVerification() {
    setBusy(true); setError(""); setNotice("");
    try {
      await completeProtectedEmailVerification(verificationCode.trim().toLowerCase());
      setManagerVerificationRequired(false); setVerificationRequested(false); setVerificationCode(""); setMode("sign_in");
      setNotice("ยืนยัน recovery email แล้ว เข้าสู่ระบบด้วยรหัสพนักงานและ PIN ได้เลย");
    } catch {
      setError("รหัสยืนยันไม่ถูกต้อง หมดอายุ หรือยังส่งไม่สำเร็จ");
    } finally { setBusy(false); }
  }

  return <section className="employee-pin-card" aria-labelledby="employee-pin-title">
    <div className="employee-pin-card__heading">
      <div><p className="employee-pin-card__eyebrow">{protectedIdentity ? "PROTECTED EMPLOYEE ACCESS" : "LOCAL · SYNTHETIC EMPLOYEE ACCESS"}</p><h2 id="employee-pin-title">เข้าสู่ระบบพนักงาน</h2></div>
      <div className="employee-pin-card__tabs" aria-label="วิธีเข้าสู่ระบบ">
        <button type="button" aria-pressed={mode === "sign_in"} onClick={() => { setMode("sign_in"); setPin(""); setInitialPin(""); setConfirmation(""); setError(""); }}>เข้าสู่ระบบ</button>
        <button type="button" aria-pressed={mode === "setup"} onClick={() => { setMode("setup"); setPin(""); setInitialPin(""); setSetupCode(""); setConfirmation(""); setError(""); }}>ตั้ง PIN ครั้งแรก</button>
      </div>
    </div>
    <p className="employee-pin-card__note">{protectedIdentity
      ? "ใช้รหัสพนักงานและ PIN ที่ผู้จัดการตั้งค่าไว้ บัญชีที่ยังไม่เปิดใช้งานหรือถูกระงับจะเข้าสู่ระบบไม่ได้"
      : "ใช้ได้เฉพาะบัญชีสังเคราะห์ในเครื่องพัฒนา พนักงานลงทะเบียนเองไม่ได้"}</p>
    <form className="employee-pin-form" onSubmit={(event) => void submit(event)}>
      <label>รหัสพนักงาน
        <input value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} autoComplete="username" maxLength={12} required />
      </label>
      {mode === "setup" && protectedIdentity && <label>รหัสตั้งค่าแบบใช้ครั้งเดียว
        <input type="text" autoComplete="one-time-code" inputMode="text" value={setupCode}
          onChange={(event) => setSetupCode(event.target.value.trim().toLowerCase())} pattern="[a-f0-9]{64}" maxLength={64} required />
      </label>}
      {mode === "setup" && !protectedIdentity && <label>PIN เริ่มต้น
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
      {notice && <p className="employee-pin-card__note" role="status">{notice}</p>}
      {mode === "setup" && <p className="employee-pin-card__note">{protectedIdentity
        ? "ใช้รหัสที่ได้รับจากเจ้าของหรือผู้จัดการที่ได้รับอนุญาต รหัสหมดอายุภายในหนึ่งวันและใช้ได้ครั้งเดียว ห้ามเลือก PIN 000000"
        : "รหัสเริ่มต้นคือ 000000 และหน้าต่างตั้งค่ามีอายุหนึ่งวัน หลังครบห้าครั้งที่กรอกผิดจะพักห้านาที"}</p>}
      <button className="employee-pin-card__submit" type="submit" disabled={busy}>
        {busy ? "กำลังตรวจสอบ…" : mode === "setup" ? protectedIdentity ? "บันทึก PIN" : "ตั้งค่าและเข้าสู่ระบบ" : "เข้าสู่ระบบ"}
      </button>
    </form>
    {protectedIdentity && managerVerificationRequired && <section className="employee-pin-card__manager-recovery" aria-labelledby="manager-recovery-title">
      <h3 id="manager-recovery-title">ยืนยัน recovery email ผู้จัดการ</h3>
      <p>การยืนยันอีเมลไม่ใช่ MFA; ผู้จัดการต้องยืนยันอีเมลที่ลงทะเบียนก่อนเข้าสู่ระบบ</p>
      <button type="button" className="employee-pin-card__submit" disabled={busy || !employeeId.trim()} onClick={() => void requestManagerVerification()}>
        {busy ? "กำลังตรวจสอบ…" : verificationRequested ? "ขอรหัสใหม่" : "ขอรหัสยืนยันทางอีเมล"}
      </button>
      {verificationRequested && <form className="employee-pin-form" onSubmit={(event) => { event.preventDefault(); void completeManagerVerification(); }}>
        <label>รหัสยืนยันจากอีเมล<input type="text" autoComplete="one-time-code" inputMode="text" value={verificationCode}
          onChange={(event) => setVerificationCode(event.target.value.trim().toLowerCase())} pattern="[a-f0-9]{64}" maxLength={64} required /></label>
        <button className="employee-pin-card__submit" type="submit" disabled={busy}>ยืนยันอีเมล</button>
      </form>}
    </section>}
  </section>;
}
