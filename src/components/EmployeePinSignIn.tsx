import { useState, type FormEvent } from "react";
import type { AdminSession } from "../../packages/contracts/src";
import { completeProtectedEmailVerification, createEmployeePinSession, createProtectedEmployeePinSession,
  completeProtectedManagerPinRecovery, requestProtectedManagerEmailVerification, requestProtectedManagerPinRecovery,
  setupEmployeePin, setupProtectedEmployeePin } from "../client/admin-api";
import { PublicApiError } from "../client/public-api";
import "./employee-pin.css";

type Mode = "sign_in" | "setup" | "protected_setup" | "request_manager_verification" | "complete_manager_verification"
  | "request_manager_pin_recovery" | "complete_manager_pin_recovery";

export function EmployeePinSignIn({ onAuthenticated, protectedIdentity = false }: {
  onAuthenticated: (session: AdminSession) => void;
  protectedIdentity?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("sign_in");
  const [employeeId, setEmployeeId] = useState("");
  const [pin, setPin] = useState("");
  const [initialPin, setInitialPin] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "request_manager_verification") {
        await requestProtectedManagerEmailVerification(employeeId.trim().toUpperCase());
        setMode("complete_manager_verification");
        setMessage("หากผู้จัดการและอีเมลพร้อมใช้งาน ระบบจะส่งรหัสใช้ครั้งเดียวไปยังอีเมลที่ลงทะเบียนไว้ การยืนยันอีเมลไม่ใช่ MFA");
      } else if (mode === "complete_manager_verification") {
        await completeProtectedEmailVerification(verificationToken.trim().toLowerCase());
        setMode("sign_in");
        setVerificationToken("");
        setMessage("ยืนยันอีเมลแล้ว เข้าสู่ระบบด้วยรหัสพนักงานและ PIN ได้");
      } else if (mode === "request_manager_pin_recovery") {
        await requestProtectedManagerPinRecovery(employeeId.trim().toUpperCase());
        setMode("complete_manager_pin_recovery");
        setMessage("หากผู้จัดการมีอีเมลที่ยืนยันแล้ว ระบบจะส่งรหัสกู้คืน PIN แบบใช้ครั้งเดียวให้ โปรดใช้รหัสก่อนหมดอายุ");
      } else if (mode === "complete_manager_pin_recovery") {
        await completeProtectedManagerPinRecovery({ token: verificationToken.trim().toLowerCase(), pin, pinConfirmation: confirmation });
        setMode("sign_in");
        setVerificationToken(""); setPin(""); setConfirmation("");
        setMessage("เปลี่ยน PIN แล้ว เข้าสู่ระบบด้วย PIN ใหม่ได้");
      } else if (mode === "protected_setup") {
        const result = await setupProtectedEmployeePin({ employeeId: employeeId.trim().toUpperCase(),
          setupCode: setupCode.trim().toLowerCase(), pin, pinConfirmation: confirmation });
        setMode("sign_in");
        setSetupCode(""); setPin(""); setConfirmation("");
        setMessage(result.emailVerificationRequired
          ? "ตั้ง PIN แล้ว ผู้จัดการต้องยืนยันอีเมลที่ลงทะเบียนก่อนจึงจะเข้าสู่ระบบได้"
          : "ตั้ง PIN แล้ว เข้าสู่ระบบด้วย PIN ใหม่ได้");
      } else {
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
      }
    } catch (cause) {
      if (cause instanceof PublicApiError && [410, 422, 429].includes(cause.status)) setError(cause.message);
      else if (mode.includes("manager_verification")) {
        setError("ยืนยันอีเมลผู้จัดการไม่ได้ ตรวจสอบรหัสพนักงาน รหัสจากอีเมล และการตั้งค่าผู้ให้บริการที่ได้รับอนุมัติ");
      }
      else if (mode.includes("manager_pin_recovery")) setError("กู้คืน PIN ไม่สำเร็จ ตรวจสอบรหัสพนักงาน รหัสจากอีเมล และ PIN ใหม่");
      else setError(mode === "setup" || mode === "protected_setup"
        ? "ยืนยันรหัสพนักงานหรือ PIN ไม่สำเร็จ หากหมดเวลาตั้งค่า ให้ติดต่อผู้จัดการที่ได้รับอนุญาต"
        : "รหัสพนักงานหรือ PIN ไม่ถูกต้อง หรือบัญชีถูกระงับ");
    } finally {
      setBusy(false);
    }
  }

  return <section className="employee-pin-card" aria-labelledby="employee-pin-title">
    <div className="employee-pin-card__heading">
      <div><p className="employee-pin-card__eyebrow">{protectedIdentity ? "PROTECTED EMPLOYEE ACCESS" : "LOCAL · SYNTHETIC EMPLOYEE ACCESS"}</p><h2 id="employee-pin-title">เข้าสู่ระบบพนักงาน</h2></div>
      {<div className="employee-pin-card__tabs" aria-label="วิธีเข้าสู่ระบบ">
        <button type="button" aria-pressed={mode === "sign_in"} onClick={() => { setMode("sign_in"); setPin(""); setInitialPin(""); setSetupCode(""); setVerificationToken(""); setConfirmation(""); setError(""); setMessage(""); }}>เข้าสู่ระบบ</button>
        {protectedIdentity
          ? <>
            <button type="button" aria-pressed={mode === "protected_setup"} onClick={() => { setMode("protected_setup"); setPin(""); setSetupCode(""); setConfirmation(""); setError(""); setMessage(""); }}>ตั้ง PIN ด้วยรหัสจากผู้จัดการ</button>
            <button type="button" aria-pressed={mode === "request_manager_verification"} onClick={() => { setMode("request_manager_verification"); setError(""); setMessage(""); }}>ยืนยันอีเมลผู้จัดการ</button>
            <button type="button" aria-pressed={mode === "request_manager_pin_recovery" || mode === "complete_manager_pin_recovery"} onClick={() => { setMode("request_manager_pin_recovery"); setVerificationToken(""); setPin(""); setConfirmation(""); setError(""); setMessage(""); }}>ลืม PIN ผู้จัดการ</button>
          </>
          : <button type="button" aria-pressed={mode === "setup"} onClick={() => { setMode("setup"); setPin(""); setInitialPin(""); setConfirmation(""); setError(""); setMessage(""); }}>ตั้ง PIN ครั้งแรก</button>}
      </div>}
    </div>
    <p className="employee-pin-card__note">{protectedIdentity
      ? mode === "protected_setup" ? "ตั้ง PIN ได้เมื่อผู้จัดการให้รหัสครั้งเดียวที่ยังไม่หมดอายุเท่านั้น รหัสจะใช้ซ้ำไม่ได้และ PIN เริ่มต้นไม่ถูกใช้ในบัญชีจริง"
        : mode.includes("manager_verification") ? "ใช้รหัสพนักงานของผู้จัดการและอีเมลที่บันทึกไว้ ผู้จัดการต้องยืนยันอีเมลก่อนเข้าถึงระบบ"
          : mode.includes("manager_pin_recovery") ? "กู้คืนได้เฉพาะผู้จัดการที่ยืนยันอีเมลแล้ว รหัสส่งไปยังอีเมลที่ผูกกับบัญชีและใช้ได้ครั้งเดียว"
          : "ใช้รหัสพนักงานและ PIN ที่ผู้จัดการตั้งค่าไว้ บัญชีที่ยังไม่เปิดใช้งานหรือถูกระงับจะเข้าสู่ระบบไม่ได้"
      : "ใช้ได้เฉพาะบัญชีสังเคราะห์ในเครื่องพัฒนา พนักงานลงทะเบียนเองไม่ได้"}</p>
    <form className="employee-pin-form" onSubmit={(event) => void submit(event)}>
      {mode !== "complete_manager_verification" && mode !== "complete_manager_pin_recovery" && <label>รหัสพนักงาน
        <input value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} autoComplete="username" maxLength={12} required />
      </label>}
      {mode === "request_manager_verification" && <p className="employee-pin-card__note">คำขอจะส่งได้เฉพาะไปยังอีเมลผู้จัดการที่บันทึกไว้ ระบบไม่เปิดเผยว่ารหัสพนักงานมีอยู่หรือไม่</p>}
      {mode === "complete_manager_verification" && <label>รหัสยืนยันจากอีเมล
        <input value={verificationToken} onChange={(event) => setVerificationToken(event.target.value.trim().toLowerCase())}
          autoComplete="one-time-code" inputMode="text" pattern="[a-f0-9]{64}" maxLength={64} required />
      </label>}
      {mode === "complete_manager_pin_recovery" && <label>รหัสกู้คืนจากอีเมล
        <input value={verificationToken} onChange={(event) => setVerificationToken(event.target.value.trim().toLowerCase())}
          autoComplete="one-time-code" inputMode="text" pattern="[a-f0-9]{64}" maxLength={64} required />
      </label>}
      {mode === "setup" && <label>PIN เริ่มต้น
        <input type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={initialPin} onChange={(event) => setInitialPin(event.target.value)} required />
      </label>}
      {mode === "protected_setup" && <label>รหัสตั้งค่าแบบใช้ครั้งเดียว
        <input value={setupCode} onChange={(event) => setSetupCode(event.target.value.trim().toLowerCase())}
          autoComplete="one-time-code" inputMode="text" pattern="[a-f0-9]{64}" maxLength={64} required />
      </label>}
      {(mode === "sign_in" || mode === "setup" || mode === "protected_setup" || mode === "complete_manager_pin_recovery") && <label>{mode === "setup" || mode === "protected_setup" || mode === "complete_manager_pin_recovery" ? "เลือก PIN ส่วนตัว 6 หลัก" : "PIN 6 หลัก"}
        <input type="password" inputMode="numeric" autoComplete={mode === "setup" || mode === "protected_setup" || mode === "complete_manager_pin_recovery" ? "new-password" : "current-password"}
          pattern="[0-9]{6}" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value)} required />
      </label>}
      {(mode === "setup" || mode === "protected_setup" || mode === "complete_manager_pin_recovery") && <label>ยืนยัน PIN อีกครั้ง
        <input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6}
          value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
      </label>}
      {error && <p className="employee-pin-card__error" role="alert">{error}</p>}
      {message && <p className="employee-pin-card__note" role="status">{message}</p>}
      {mode === "setup" && <p className="employee-pin-card__note">รหัสเริ่มต้นคือ 000000 และหน้าต่างตั้งค่ามีอายุหนึ่งวัน หลังครบห้าครั้งที่กรอกผิดจะพักห้านาที</p>}
      <button className="employee-pin-card__submit" type="submit" disabled={busy}>
        {busy ? "กำลังตรวจสอบ…" : mode === "setup" ? "ตั้งค่าและเข้าสู่ระบบ" : mode === "protected_setup" ? "ตั้ง PIN จริง"
          : mode === "request_manager_verification" ? "ขอรหัสยืนยัน"
            : mode === "complete_manager_verification" ? "ยืนยันอีเมล"
              : mode === "request_manager_pin_recovery" ? "ขอรหัสกู้คืน PIN"
                : mode === "complete_manager_pin_recovery" ? "เปลี่ยน PIN" : "เข้าสู่ระบบ"}
      </button>
    </form>
  </section>;
}
