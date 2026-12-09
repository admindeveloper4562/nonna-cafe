import { useRef, useState, type FormEvent } from "react";
import { PublicApiError } from "../../../src/client/public-api";
import type { AdminSession } from "../../../packages/contracts/src";
import { completeStagingEmailEnrollment, completeStagingEmailLogin, requestStagingEmailEnrollment, requestStagingEmailLogin } from "../../../src/client/staging-owner-email-api";

export function StagingOwnerEmailSignIn({ onAuthenticated, onBack }: { onAuthenticated: (session: AdminSession) => void; onBack: () => void }) {
  const [mode, setMode] = useState<"login" | "enrollment">("login");
  const [challenge, setChallenge] = useState<{ challengeId: string; requestId?: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const locked = useRef(false);
  function reset(next: typeof mode) {
    setMode(next); setChallenge(null); setPassword(""); setConfirmation(""); setCode(""); setError(""); setMessage("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage(""); setError("");
    try {
      if (!challenge) {
        const result = mode === "enrollment" ? await requestStagingEmailEnrollment() : await requestStagingEmailLogin(email.trim(), password);
        setChallenge(result);
        setMessage("ระบบรับคำขอส่งรหัสแล้ว โปรดตรวจสอบกล่องจดหมายเจ้าของ รหัสใช้ได้ครั้งเดียวภายใน 5 นาที");
      } else if (mode === "enrollment") {
        if (password !== confirmation) { setError("รหัสผ่านและการยืนยันต้องตรงกัน"); return; }
        await completeStagingEmailEnrollment(challenge.challengeId, code, password, confirmation);
        reset("login");
        setMessage("ยืนยันและสร้างบัญชีเจ้าของแล้ว โปรดเข้าสู่ระบบด้วยรหัสผ่านและรหัสอีเมลชุดใหม่ (รออย่างน้อย 1 นาทีจากคำขอก่อนหน้า)");
      } else {
        if (!challenge.requestId) throw new Error("Missing login challenge");
        const session = await completeStagingEmailLogin(email.trim(), password, challenge.challengeId, challenge.requestId, code);
        reset("login");
        onAuthenticated(session);
      }
    } catch (failure) {
      setCode("");
      setError(failure instanceof PublicApiError && failure.status === 404
        ? "การยืนยันผ่านอีเมลยังไม่เปิดใช้งานในพรีวิวนี้ โปรดกลับไปยังหน้าลงชื่อเข้าใช้"
        : "ไม่สามารถยืนยันบัญชีได้ ตรวจสอบข้อมูล รอให้พ้นข้อจำกัดการส่งรหัส หรือขอรหัสใหม่เมื่อรหัสหมดอายุ");
    }
    finally { locked.current = false; setBusy(false); }
  }
  return <main className="admin-signin"><section className="admin-signin__card protected-signin" aria-labelledby="staging-email-owner-title">
    <p className="admin-kicker">NONNA · Private staging</p>
    <h1 id="staging-email-owner-title">ยืนยันเจ้าของผ่านอีเมล</h1>
    <p className="admin-signin__intro">สำหรับบัญชีเจ้าของที่กำหนดไว้เท่านั้น ต้องใช้รหัสผ่านร่วมกับรหัสอีเมลครั้งเดียว ไม่ใช่การรับรอง MFA สำหรับระบบจริง</p>
    <div className="protected-signin__tabs" aria-label="เลือกขั้นตอน">
      <button type="button" aria-pressed={mode === "login"} disabled={busy} onClick={() => reset("login")}>เข้าสู่ระบบ</button>
      <button type="button" aria-pressed={mode === "enrollment"} disabled={busy} onClick={() => reset("enrollment")}>ตั้งค่าบัญชีที่ยังไม่เสร็จ</button>
    </div>
    <form className="protected-signin__form" onSubmit={event => void submit(event)}>
      {mode === "login" && <>
        <label>อีเมล<input type="email" autoComplete="username" required value={email} readOnly={busy || Boolean(challenge)} onChange={event => setEmail(event.target.value)} /></label>
        <label>รหัสผ่าน<input type="password" autoComplete="current-password" required value={password} readOnly={busy || Boolean(challenge)} onChange={event => setPassword(event.target.value)} /></label>
      </>}
      {mode === "enrollment" && !challenge && <p>ต้องมีการอนุมัติการตั้งค่าครั้งใหม่จากผู้ดูแลระบบ บัญชีที่ตั้งค่าปัจจัยยืนยันแล้วจะไม่ถูกเปลี่ยนวิธีโดยอัตโนมัติ</p>}
      {challenge && <label>รหัสอีเมล 6 หลัก<input type="password" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event => setCode(event.target.value.trim())} /></label>}
      {mode === "enrollment" && challenge && <>
        <label>สร้างรหัสผ่าน<input type="password" minLength={12} maxLength={128} autoComplete="new-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
        <label>ยืนยันรหัสผ่าน<input type="password" minLength={12} maxLength={128} autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>
      </>}
      {message && <p className="admin-success" role="status">{message}</p>}
      {error && <p className="admin-alert" role="alert">{error}</p>}
      <button type="submit" className="admin-primary-button" disabled={busy}>{busy ? "กำลังตรวจสอบ…" : challenge ? "ยืนยันรหัส" : "ขอรหัสจากอีเมล"}</button>
      {challenge && <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => reset(mode)}>ยกเลิกและเริ่มใหม่</button>}
      <button type="button" className="admin-secondary-button" disabled={busy} onClick={onBack}>กลับไปยังวิธียืนยันเดิม</button>
    </form>
  </section></main>;
}
