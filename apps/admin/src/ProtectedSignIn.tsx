import { useState, type FormEvent } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import {
  completeProtectedOwnerBootstrap,
  createProtectedPasswordSession,
  requestProtectedOwnerBootstrap,
} from "../../../src/client/admin-api";
import { PublicApiError } from "../../../src/client/public-api";

type Mode = "sign_in" | "request_owner" | "complete_owner";

export function ProtectedSignIn({ onAuthenticated, error }: {
  onAuthenticated: (session: AdminSession) => void;
  error: string;
}) {
  const [mode, setMode] = useState<Mode>("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    setMessage("");
    try {
      if (mode === "sign_in") {
        onAuthenticated(await createProtectedPasswordSession(email.trim(), password));
      } else if (mode === "request_owner") {
        await requestProtectedOwnerBootstrap();
        setMode("complete_owner");
        setMessage("หากเปิดการตั้งค่าเจ้าของไว้ ระบบจะส่งรหัสใช้ครั้งเดียวไปยังอีเมลที่กำหนดไว้");
      } else {
        if (password !== confirmation) {
          setFormError("รหัสผ่านและการยืนยันต้องตรงกัน");
          return;
        }
        await completeProtectedOwnerBootstrap(token.trim(), password, confirmation);
        setMode("sign_in");
        setPassword("");
        setToken("");
        setConfirmation("");
        setMessage("ยืนยันอีเมลและตั้งบัญชีเจ้าของแล้ว เข้าสู่ระบบได้เลย");
      }
    } catch (cause) {
      setFormError(cause instanceof PublicApiError && cause.status === 429
        ? "มีการร้องขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่"
        : "เข้าสู่ระบบหรือยืนยันบัญชีไม่ได้ ตรวจสอบข้อมูลแล้วลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return <main className="admin-signin">
    <section className="admin-signin__card protected-signin" aria-labelledby="protected-signin-title">
      <p className="admin-kicker">NONNA · การเข้าถึงที่ได้รับการป้องกัน</p>
      <h1 id="protected-signin-title">พื้นที่จัดการร้าน</h1>
      <p className="admin-signin__intro">ใช้บัญชีที่ได้รับอนุญาตและยืนยันอีเมลแล้ว การยืนยันอีเมลไม่ใช่การยืนยันตัวตนหลายปัจจัย</p>
      <div className="protected-signin__tabs" aria-label="เลือกขั้นตอน">
        <button type="button" aria-pressed={mode === "sign_in"} onClick={() => { setMode("sign_in"); setFormError(""); setMessage(""); }}>เข้าสู่ระบบ</button>
        <button type="button" aria-pressed={mode !== "sign_in"} onClick={() => { setMode("request_owner"); setFormError(""); setMessage(""); }}>ตั้งค่าบัญชีเจ้าของ</button>
      </div>
      <form className="protected-signin__form" onSubmit={(event) => void submit(event)}>
        {mode === "sign_in" && <>
          <label>อีเมล<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>รหัสผ่าน<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        </>}
        {mode === "complete_owner" && <>
          <label>รหัสยืนยันจากอีเมล<input type="text" autoComplete="one-time-code" inputMode="text" value={token}
            onChange={(event) => setToken(event.target.value.trim().toLowerCase())} pattern="[a-f0-9]{64}" maxLength={64} required /></label>
          <label>สร้างรหัสผ่าน<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <label>ยืนยันรหัสผ่าน<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
        </>}
        {error && <p className="admin-alert" role="alert">{error}</p>}
        {formError && <p className="admin-alert" role="alert">{formError}</p>}
        {message && <p className="admin-success" role="status">{message}</p>}
        <button className="admin-primary-button" type="submit" disabled={busy}>
          {busy ? "กำลังตรวจสอบ…" : mode === "sign_in" ? "เข้าสู่ระบบ" : mode === "request_owner" ? "ส่งรหัสยืนยัน" : "ยืนยันและสร้างบัญชี"}
        </button>
        {mode === "complete_owner" && <button className="admin-secondary-button" type="button" disabled={busy}
          onClick={() => { setMode("request_owner"); setToken(""); setPassword(""); setConfirmation(""); setFormError(""); setMessage(""); }}>
          ขอรหัสใหม่
        </button>}
      </form>
      <p className="admin-signin__foot">การเข้าถึงนี้ต้องเปิดใช้โดยผู้ดูแลระบบและผ่านการตรวจสอบก่อนใช้งานจริง</p>
    </section>
  </main>;
}
