import { useState, type FormEvent } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import {
  completeAccountEmailVerification,
  completeAccountPasswordRecovery,
  completeManagerPinRecovery,
  getDevelopmentMailbox,
  requestAccountEmailVerification,
  requestAccountPasswordRecovery,
  requestManagerEmailVerification,
  requestManagerPinRecovery,
  setupDevelopmentEmailPassword,
} from "../../../src/client/admin-api";
import { PublicApiError } from "../../../src/client/public-api";

type TokenAction = "account_verification" | "account_recovery" | "manager_verification" | "manager_pin_recovery";

export function AccountAccessPanel({ session }: { session: AdminSession }) {
  const isManager = session.user.role === "manager";
  const isAccountOwner = session.user.role === "owner" || session.user.role === "marketing";
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [token, setToken] = useState("");
  const [tokenAction, setTokenAction] = useState<TokenAction>(isManager ? "manager_verification" : "account_verification");
  const [canResend, setCanResend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function setupPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await setupDevelopmentEmailPassword(password, passwordConfirmation, session.csrfToken);
      setPassword("");
      setPasswordConfirmation("");
      setTokenAction("account_verification");
      setCanResend(true);
      setStatus("คำขอได้รับการยอมรับแล้ว ตรวจอีเมลของบัญชีนี้เพื่อยืนยันตัวตน");
    } catch (cause) {
      if (cause instanceof PublicApiError && cause.status === 409) {
        setCanResend(true);
        setStatus("บัญชีนี้ตั้งรหัสผ่านแล้ว ขอรหัสยืนยันใหม่ได้ด้านล่าง");
      } else setError("ตั้งรหัสผ่านไม่ได้ ตรวจข้อมูลแล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function requestVerification() {
    await run(async () => {
      await requestAccountEmailVerification(session.csrfToken);
      setTokenAction("account_verification");
    }, "คำขอได้รับการยอมรับแล้ว ตรวจอีเมลของบัญชีนี้");
  }

  async function requestRecovery() {
    await run(async () => {
      await requestAccountPasswordRecovery(session.user.email);
      setTokenAction("account_recovery");
    }, "หากบัญชีนี้ใช้การกู้คืนรหัสผ่านได้ ระบบจะส่งรหัสไปยังอีเมลของบัญชีนี้");
  }

  async function requestManagerVerification() {
    await run(async () => {
      await requestManagerEmailVerification(session.csrfToken);
      setTokenAction("manager_verification");
    }, "คำขอได้รับการยอมรับแล้ว ตรวจอีเมลที่ลงทะเบียนของคุณ");
  }

  async function requestPinRecovery() {
    await run(async () => {
      await requestManagerPinRecovery(session.user.email);
      setTokenAction("manager_pin_recovery");
    }, "หากอีเมลนี้ผ่านการยืนยันแล้ว ระบบจะส่งรหัสกู้คืน PIN ไปยังบัญชีของคุณ");
  }

  async function loadLocalMailbox() {
    setBusy(true);
    setError("");
    try {
      const { messages } = await getDevelopmentMailbox(session.user.email);
      const message = messages.at(-1);
      if (!message) {
        setStatus("ไม่พบข้อความใหม่ในกล่องจดหมายสังเคราะห์นี้ หากใช้ผู้ให้บริการที่เปิดใช้งาน ให้ตรวจกล่องจดหมายของคุณ");
        return;
      }
      const code = message.text.trim().match(/[a-f0-9]{64}$/)?.[0];
      const action = actionFromKey(message.idempotencyKey);
      if (!code || !action) {
        setStatus("ข้อความล่าสุดไม่มีรหัสยืนยันที่ใช้ได้");
        return;
      }
      setToken(code);
      setTokenAction(action);
      setStatus("โหลดรหัสจากกล่องจดหมายพัฒนาในเครื่องแล้ว กรอกรหัสด้านล่างเพื่อดำเนินการต่อ");
    } catch {
      setError("เปิดกล่องจดหมายพัฒนาในเครื่องไม่ได้");
    } finally { setBusy(false); }
  }

  async function completeAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setError("กรอกรหัสยืนยัน 64 ตัวอักษรจากอีเมล");
      return;
    }
    if (tokenAction === "account_recovery" && password !== passwordConfirmation) {
      setError("รหัสผ่านใหม่ทั้งสองช่องต้องตรงกัน");
      return;
    }
    if (tokenAction === "manager_pin_recovery" && (newPin.length !== 6 || newPin !== pinConfirmation || newPin === "000000")) {
      setError("กำหนด PIN ใหม่ 6 หลักที่ไม่ใช่ PIN เริ่มต้น แล้วกรอกให้ตรงกัน");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (tokenAction === "account_verification" || tokenAction === "manager_verification") {
        await completeAccountEmailVerification(token);
        setStatus("ยืนยันอีเมลของบัญชีนี้แล้ว");
      } else if (tokenAction === "account_recovery") {
        await completeAccountPasswordRecovery(token, password, passwordConfirmation);
        setPassword("");
        setPasswordConfirmation("");
        setStatus("เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบใหม่");
      } else {
        await completeManagerPinRecovery(token, newPin, pinConfirmation);
        setNewPin("");
        setPinConfirmation("");
        setStatus("เปลี่ยน PIN แล้ว เซสชันเดิมถูกเพิกถอน");
      }
      setToken("");
    } catch {
      setToken("");
      setError("ใช้รหัสนี้ไม่ได้หรือหมดอายุ ขอรหัสใหม่แล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function run(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      setStatus(successMessage);
    } catch {
      setError("ส่งคำขอไม่ได้ ลองอีกครั้งภายหลัง");
    } finally { setBusy(false); }
  }

  if (!isAccountOwner && !isManager) return null;

  return <section className="admin-account-access admin-category-workspace" aria-labelledby="account-access-title">
    <div className="admin-category-heading">
      <div><p className="admin-kicker">การเข้าถึงบัญชี · สภาพแวดล้อมพัฒนา</p><h2 id="account-access-title">ยืนยันอีเมลและกู้คืนบัญชี</h2>
        <p>จัดการได้เฉพาะบัญชีของคุณ: {session.user.email}</p></div>
    </div>
    <p className="admin-form-warning">ใช้กับข้อมูลสังเคราะห์ในเครื่องพัฒนาเท่านั้น ยังไม่เปิดการเข้าสู่ระบบจริงหรือการส่งอีเมลจริง</p>
    {isAccountOwner && <>
      <form className="admin-menu-form" onSubmit={(event) => void setupPassword(event)}>
        <h3>ตั้งรหัสผ่านและขอรหัสยืนยัน</h3>
        <div className="admin-form-grid">
          <label><span>กำหนดรหัสผ่านสำหรับบัญชี</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <label><span>ยืนยันรหัสผ่าน</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} /></label>
        </div>
        <div className="admin-form-actions"><button className="admin-primary-button" type="submit" disabled={busy}>ตั้งรหัสผ่าน</button>
          <button className="admin-secondary-button" type="button" disabled={busy || !canResend} onClick={() => void requestVerification()}>ขอรหัสยืนยันอีเมลอีกครั้ง</button>
          <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void requestRecovery()}>ขอรหัสกู้คืนรหัสผ่าน</button></div>
      </form>
    </>}
    {isManager && <div className="admin-form-actions admin-account-access__manager-actions">
      <button className="admin-primary-button" type="button" disabled={busy} onClick={() => void requestManagerVerification()}>ส่งรหัสยืนยันอีเมลของฉัน</button>
      <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void requestPinRecovery()}>ขอรหัสกู้คืน PIN ของฉัน</button>
    </div>}
    <div className="admin-form-actions admin-account-access__mailbox">
      <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void loadLocalMailbox()}>เปิดกล่องจดหมายสังเคราะห์ในเครื่อง</button>
      <small>รหัสในกล่องทดสอบอยู่ในหน่วยความจำของหน้านี้ชั่วคราว และจะไม่ถูกบันทึกลง URL</small>
    </div>
    <form className="admin-menu-form" onSubmit={(event) => void completeAction(event)}>
      <h3>{actionLabel(tokenAction)}</h3>
      <label><span>รหัสใช้ครั้งเดียวจากอีเมล</span><input type="password" inputMode="text" autoComplete="one-time-code" maxLength={64} required value={token} onChange={(event) => setToken(event.target.value.trim().toLowerCase())} /></label>
      {tokenAction === "account_recovery" && <div className="admin-form-grid">
        <label><span>รหัสผ่านใหม่</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label><span>ยืนยันรหัสผ่านใหม่</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} /></label>
      </div>}
      {tokenAction === "manager_pin_recovery" && <div className="admin-form-grid">
        <label><span>PIN ใหม่ 6 หลัก</span><input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} required value={newPin} onChange={(event) => setNewPin(event.target.value)} /></label>
        <label><span>ยืนยัน PIN ใหม่</span><input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} required value={pinConfirmation} onChange={(event) => setPinConfirmation(event.target.value)} /></label>
      </div>}
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {status && <p className="admin-form-warning" role="status">{status}</p>}
      <div className="admin-form-actions"><button className="admin-primary-button" type="submit" disabled={busy}>{busy ? "กำลังตรวจสอบ…" : "ดำเนินการต่อ"}</button></div>
    </form>
  </section>;
}

function actionFromKey(key: string): TokenAction | null {
  if (key.startsWith("auth-account_email_verification:")) return "account_verification";
  if (key.startsWith("auth-account_password_recovery:")) return "account_recovery";
  if (key.startsWith("auth-manager_email_verification:")) return "manager_verification";
  if (key.startsWith("auth-manager_pin_recovery:")) return "manager_pin_recovery";
  return null;
}

function actionLabel(action: TokenAction) {
  switch (action) {
    case "account_verification":
    case "manager_verification": return "ยืนยันอีเมล";
    case "account_recovery": return "เปลี่ยนรหัสผ่าน";
    case "manager_pin_recovery": return "เปลี่ยน PIN ผู้จัดการ";
  }
}
