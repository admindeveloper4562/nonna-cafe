import { useState, type FormEvent } from "react";
import { StagingOwnerEmailSignIn } from "./StagingOwnerEmailSignIn";
import type { AdminSession } from "../../../packages/contracts/src";
import {
  completeProtectedOwnerBootstrap,
  completeProtectedPasswordRecovery,
  createProtectedPasswordSession,
  requestProtectedPasswordRecovery,
  requestProtectedOwnerBootstrap,
  prepareStagingOwnerFactor,
} from "../../../src/client/admin-api";
import { PublicApiError } from "../../../src/client/public-api";

type Mode = "sign_in" | "request_owner" | "prepare_owner" | "complete_owner" | "request_recovery" | "complete_recovery";

export function ProtectedSignIn({ onAuthenticated, error }: {
  onAuthenticated: (session: AdminSession) => void;
  error: string;
}) {
  const staging = window.location.origin === "https://staging-nonna.admin-developer4562.workers.dev";
  const [emailMethod, setEmailMethod] = useState(false);
  const [mode, setMode] = useState<Mode>("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [factorSecret, setFactorSecret] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");

  function clearProof() {
    setToken(""); setPassword(""); setConfirmation(""); setMfaCode(""); setFactorSecret(""); setRecoveryCodes([]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    setMessage("");
    try {
      if (mode === "sign_in") {
        onAuthenticated(await createProtectedPasswordSession(email.trim(), password, staging ? mfaCode.trim().toLowerCase() : undefined));
      } else if (mode === "request_owner") {
        await requestProtectedOwnerBootstrap();
        setMode(staging ? "prepare_owner" : "complete_owner");
        setMessage(staging
          ? "ใช้รหัสครั้งเดียวที่ส่งไปยังอีเมลเจ้าของผ่านช่องทางที่ได้รับอนุมัติแล้ว ระบบ staging จะไม่ส่งอีเมล"
          : "หากเปิดการตั้งค่าเจ้าของไว้ ระบบจะส่งรหัสใช้ครั้งเดียวไปยังอีเมลที่กำหนดไว้");
      } else if (mode === "prepare_owner") {
        const prepared = await prepareStagingOwnerFactor(token.trim());
        setFactorSecret(prepared.secret);
        setMfaCode("");
        setMode("complete_owner");
        setMessage("เพิ่มคีย์ในแอป Authenticator (TOTP, SHA-1, 6 หลัก, 30 วินาที) แล้วกรอกรหัสจากแอป");
      } else if (mode === "request_recovery") {
        await requestProtectedPasswordRecovery(email.trim());
        setMode("complete_recovery");
        setMessage("หากบัญชีนี้พร้อมใช้งาน ระบบจะส่งรหัสใช้ครั้งเดียวไปยังอีเมลที่ลงทะเบียนไว้");
      } else if (mode === "complete_owner") {
        if (password !== confirmation) {
          setFormError("รหัสผ่านและการยืนยันต้องตรงกัน");
          return;
        }
        const result = await completeProtectedOwnerBootstrap(token.trim(), password, confirmation, staging ? mfaCode.trim() : undefined);
        if (staging && !result.recoveryCodes) throw new Error("Owner MFA setup not verified");
        clearProof();
        if (result.recoveryCodes) setRecoveryCodes(result.recoveryCodes);
        setMode("sign_in");
        setPassword("");
        setToken("");
        setConfirmation("");
        setMessage(staging ? "ตั้งค่า MFA แล้ว โปรดเก็บรหัสกู้คืนแบบออฟไลน์ รอรหัส Authenticator ชุดถัดไปก่อนเข้าสู่ระบบ" : "ยืนยันอีเมลและตั้งบัญชีเจ้าของแล้ว เข้าสู่ระบบได้เลย");
      } else {
        if (password !== confirmation) {
          setFormError("รหัสผ่านและการยืนยันต้องตรงกัน");
          return;
        }
        await completeProtectedPasswordRecovery(token.trim(), password, confirmation);
        setMode("sign_in");
        setPassword("");
        setToken("");
        setConfirmation("");
        setMessage("เปลี่ยนรหัสผ่านแล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย");
      }
    } catch (cause) {
      setFormError(cause instanceof PublicApiError && cause.status === 429
        ? "มีการร้องขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่"
        : "เข้าสู่ระบบหรือยืนยันบัญชีไม่ได้ ตรวจสอบข้อมูลแล้วลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  if (staging && emailMethod) return <StagingOwnerEmailSignIn onAuthenticated={onAuthenticated} onBack={() => setEmailMethod(false)} />;
  return <main className="admin-signin">
    <section className="admin-signin__card protected-signin" aria-labelledby="protected-signin-title">
      <p className="admin-kicker">NONNA · การเข้าถึงที่ได้รับการป้องกัน</p>
      <h1 id="protected-signin-title">พื้นที่จัดการร้าน</h1>
      <p className="admin-signin__intro">ใช้บัญชีที่ได้รับอนุญาตและยืนยันอีเมลแล้ว การยืนยันอีเมลไม่ใช่การยืนยันตัวตนหลายปัจจัย</p>
      {staging && recoveryCodes.length === 0 && <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => { clearProof(); setMode("sign_in"); setMessage(""); setFormError(""); setEmailMethod(true); }}>ใช้รหัสยืนยันจากอีเมล (staging)</button>}
      {recoveryCodes.length > 0 ? <section aria-label="รหัสกู้คืน MFA">
        <h2>รหัสกู้คืน MFA (ใช้ครั้งเดียว)</h2>
        <p>บันทึกไว้ในที่ปลอดภัยแบบออฟไลน์ ไม่ส่งผ่านแชตหรือเก็บในภาพหน้าจอ ระบบจะไม่แสดงอีก</p>
        <ul>{recoveryCodes.map((code) => <li key={code}><code>{code}</code></li>)}</ul>
        <button type="button" className="admin-primary-button" onClick={() => setRecoveryCodes([])}>บันทึกแล้ว — ไปเข้าสู่ระบบ</button>
      </section> : <>
      <div className="protected-signin__tabs" aria-label="เลือกขั้นตอน">
        <button type="button" aria-pressed={mode === "sign_in" || mode.includes("recovery")} disabled={busy} onClick={() => { clearProof(); setMode("sign_in"); setFormError(""); setMessage(""); }}>เข้าสู่ระบบ</button>
        <button type="button" aria-pressed={mode.includes("owner")} disabled={busy} onClick={() => { clearProof(); setMode("request_owner"); setFormError(""); setMessage(""); }}>ตั้งค่าบัญชีเจ้าของ</button>
      </div>
      <form className="protected-signin__form" onSubmit={(event) => void submit(event)}>
        {mode === "sign_in" && <>
          <label>อีเมล<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>รหัสผ่าน<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {staging && <label>รหัส Authenticator 6 หลัก หรือรหัสกู้คืน<input type="password" autoComplete="one-time-code" value={mfaCode}
            onChange={(event) => setMfaCode(event.target.value.trim().toLowerCase())} pattern="(?:[0-9]{6}|[a-f0-9]{32})" maxLength={32} required /></label>}
        </>}
        {mode === "request_recovery" && <label>อีเมลบัญชี<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>}
        {mode === "prepare_owner" && <label>รหัสยืนยันจากอีเมล<input type="password" autoComplete="one-time-code" value={token}
          onChange={(event) => setToken(event.target.value.trim().toLowerCase())} pattern="[a-f0-9]{64}" maxLength={64} required /></label>}
        {(mode === "complete_owner" || mode === "complete_recovery") && <>
          {(!staging || mode !== "complete_owner") && <label>รหัสยืนยันจากอีเมล<input type="password" autoComplete="one-time-code" inputMode="text" value={token}
            onChange={(event) => setToken(event.target.value.trim().toLowerCase())} pattern="[a-f0-9]{64}" maxLength={64} required /></label>}
          {staging && mode === "complete_owner" && <>
            <p>เพิ่มบัญชี NONNA staging ในแอป Authenticator ด้วยคีย์ด้านล่าง (TOTP, SHA-1, 6 หลัก, 30 วินาที) ห้ามใช้บริการ QR ภายนอก</p>
            <label>คีย์ตั้งค่า Authenticator<input type="text" readOnly value={factorSecret} autoComplete="off" spellCheck={false} /></label>
            <label>รหัสจากแอป Authenticator<input type="password" autoComplete="one-time-code" inputMode="numeric" value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value.trim())} pattern="[0-9]{6}" maxLength={6} required /></label>
          </>}
          <label>{mode === "complete_owner" ? "สร้างรหัสผ่าน" : "รหัสผ่านใหม่"}<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <label>ยืนยันรหัสผ่าน<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
        </>}
        {error && <p className="admin-alert" role="alert">{error}</p>}
        {formError && <p className="admin-alert" role="alert">{formError}</p>}
        {message && <p className="admin-success" role="status">{message}</p>}
        <button className="admin-primary-button" type="submit" disabled={busy}>
          {busy ? "กำลังตรวจสอบ…" : mode === "sign_in" ? "เข้าสู่ระบบ" : mode === "prepare_owner" ? "ตรวจสอบรหัสและตั้งค่า Authenticator" : mode.startsWith("request") ? (staging && mode === "request_owner" ? "ใช้รหัสที่ได้รับอนุมัติ" : "ส่งรหัสยืนยัน") : mode === "complete_recovery" ? "เปลี่ยนรหัสผ่าน" : "ยืนยันและสร้างบัญชี"}
        </button>
        {(mode === "complete_owner" || mode === "complete_recovery") && <button className="admin-secondary-button" type="button" disabled={busy}
          onClick={() => { clearProof(); setMode(mode === "complete_owner" ? "request_owner" : "request_recovery"); setFormError(""); setMessage(""); }}>
          {staging && mode === "complete_owner" ? "กลับไปตรวจสอบรหัสที่ได้รับ" : "ขอรหัสใหม่"}
        </button>}
        {mode === "sign_in" && !staging && <button className="admin-secondary-button" type="button" disabled={busy}
          onClick={() => { setMode("request_recovery"); setFormError(""); setMessage(""); }}>ลืมรหัสผ่าน</button>}
      </form>
      {staging && <p className="admin-signin__foot">การเข้าสู่ระบบเจ้าของต้องใช้รหัสผ่านและ Authenticator หรือรหัสกู้คืนหนึ่งครั้ง หากสูญเสียทั้งสองวิธีต้องผ่านกระบวนการกู้คืนที่ได้รับอนุมัติแยกต่างหาก</p>}
      </>}
      <p className="admin-signin__foot">การเข้าถึงนี้ต้องเปิดใช้โดยผู้ดูแลระบบและผ่านการตรวจสอบก่อนใช้งานจริง</p>
    </section>
  </main>;
}
