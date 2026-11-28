import { useState, type FormEvent } from "react";
import type { AdminSession } from "../../../packages/contracts/src";
import { redeemStaffVoucher, verifyStaffVoucher } from "../../../src/client/vouchers-api";

export function VoucherRedemption({ session }: { session: AdminSession }) {
  const [code, setCode] = useState("");
  const [check, setCheck] = useState<Awaited<ReturnType<typeof verifyStaffVoucher>> | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice(""); setCheck(null);
    try { setCheck(await verifyStaffVoucher(code, session)); setIdempotencyKey(crypto.randomUUID()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "ตรวจสอบรหัสไม่ได้"); }
    finally { setBusy(false); }
  }

  async function redeem() {
    if (!check || !idempotencyKey) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const receipt = await redeemStaffVoucher({ code, idempotencyKey }, session);
      setNotice(`บันทึกการแลกใช้แล้ว · ${receipt.codeHint} · ${new Date(receipt.redeemedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}`);
      setCheck(null); setIdempotencyKey(""); setCode("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกการแลกใช้ไม่ได้ กรุณาลองด้วยรายการตรวจสอบเดิมอีกครั้ง"); }
    finally { setBusy(false); }
  }

  if (!session.capabilities.includes("vouchers:redeem") && !session.capabilities.includes("*")) {
    return <section className="staff-voucher"><h1>ไม่มีสิทธิ์ตรวจสอบรหัส</h1><p>บัญชีนี้ไม่สามารถแลกใช้วอเชอร์ได้</p></section>;
  }

  return <section className="staff-voucher" aria-labelledby="voucher-title">
    <p className="staff-eyebrow">SHIFT DESK · OFFER CHECK</p>
    <h1 id="voucher-title">ตรวจสอบรหัสแลกใช้</h1>
    <p>ข้อมูลตัวอย่างในเครื่องเท่านั้น · การตรวจสอบไม่บันทึกยอดขายหรือการมาเยือน</p>
    <form onSubmit={(event) => void verify(event)}>
      <label htmlFor="voucher-code">รหัสจากลูกค้า</label>
      <input id="voucher-code" autoCapitalize="characters" autoComplete="off" inputMode="text" maxLength={45} value={code} onChange={(event) => { setCode(event.target.value.toUpperCase()); setCheck(null); }} placeholder="NONNA-1234-ABCD-5678-EF90-1122-3344-5566-7788" />
      <button className="staff-button" type="submit" disabled={busy || !code.trim()}>ตรวจสอบสิทธิ์</button>
    </form>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="staff-notice" role="status">{notice}</p>}
    {check && <article className="staff-voucher-result">
      <span className="staff-state staff-state--confirmed">ตรวจสอบได้ · {check.synthetic ? "ข้อมูลสังเคราะห์" : "ข้อเสนอที่ผ่านการอนุมัติ"}</span>
      <h2>{check.title}</h2>
      <p>{check.offerTerms}</p>
      <p>เหลือสิทธิ์ {check.remainingUses} ครั้ง · หมดเขต {new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(check.validUntil))}</p>
      <button className="staff-button" type="button" disabled={busy} onClick={() => void redeem()}>ยืนยันการแลกใช้</button>
    </article>}
  </section>;
}
