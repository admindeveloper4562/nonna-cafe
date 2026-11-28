import { useEffect, useState, type FormEvent } from "react";
import type { AdminCampaign, AdminSession } from "../../../packages/contracts/src";
import { VoucherIssueInputSchema } from "../../../packages/contracts/src";
import { bangkokInputToUtc, utcToBangkokInput } from "../../../src/marketing/campaign-fields";
import { getAdminVouchers, issueAdminVoucher, updateAdminVoucher } from "../../../src/client/vouchers-api";

export function VoucherManagement({ campaign, session }: { campaign: AdminCampaign; session: AdminSession }) {
  const [vouchers, setVouchers] = useState<Awaited<ReturnType<typeof getAdminVouchers>>["vouchers"]>([]);
  const [usageLimit, setUsageLimit] = useState("1");
  const [validFrom, setValidFrom] = useState(utcToBangkokInput(new Date(Math.ceil(Date.parse(campaign.startAt) / 60_000) * 60_000).toISOString()));
  const [validUntil, setValidUntil] = useState(utcToBangkokInput(campaign.endAt));
  const [newCode, setNewCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const result = await getAdminVouchers(campaign.id);
    setVouchers(result.vouchers);
  }

  useEffect(() => {
    let active = true;
    void getAdminVouchers(campaign.id).then((result) => { if (active) setVouchers(result.vouchers); })
      .catch(() => { if (active) setError("โหลดรหัสแลกใช้ไม่ได้"); });
    return () => { active = false; };
  }, [campaign.id]);

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage(""); setNewCode("");
    const from = bangkokInputToUtc(validFrom);
    const until = bangkokInputToUtc(validUntil);
    const parsed = VoucherIssueInputSchema.safeParse({ usageLimit: Number(usageLimit), validFrom: from, validUntil: until, expectedCampaignRevision: campaign.revision });
    if (!parsed.success) { setError("ตรวจสอบจำนวนครั้งและช่วงวันที่ของรหัสอีกครั้ง"); return; }
    setBusy(true);
    try {
      const result = await issueAdminVoucher(campaign.id, parsed.data, session);
      setNewCode(result.code);
      setMessage("สร้างรหัสแล้ว · คัดลอกรหัสและบันทึกไว้อย่างปลอดภัย รหัสจะแสดงครั้งนี้ครั้งเดียว");
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "สร้างรหัสไม่ได้"); }
    finally { setBusy(false); }
  }

  async function changeState(id: string, action: "pause" | "resume" | "archive", revision: number) {
    setBusy(true); setError(""); setMessage("");
    try { await updateAdminVoucher(id, action, revision, session); await refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "เปลี่ยนสถานะรหัสไม่ได้"); }
    finally { setBusy(false); }
  }

  async function copyCode() {
    if (!navigator.clipboard) { setMessage("เลือกรหัสบนหน้าจอเพื่อคัดลอก"); return; }
    try { await navigator.clipboard.writeText(newCode); setMessage("คัดลอกรหัสแล้ว"); }
    catch { setMessage("เลือกรหัสบนหน้าจอเพื่อคัดลอก"); }
  }

  return <section className="voucher-management" aria-label="โปรโมชันและรหัสแลกใช้">
    <h4>รหัสแลกใช้ · ข้อมูลในเครื่อง</h4>
    <form onSubmit={(event) => void issue(event)}>
      <label>จำนวนครั้งสูงสุด<input type="number" min="1" max="1000" required value={usageLimit} onChange={(event) => setUsageLimit(event.target.value)} /></label>
      <label>เริ่มใช้ · เวลาเอเชีย/กรุงเทพฯ<input type="datetime-local" required value={validFrom} onChange={(event) => setValidFrom(event.target.value)} /></label>
      <label>สิ้นสุด · เวลาเอเชีย/กรุงเทพฯ<input type="datetime-local" required value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></label>
      <button type="submit" disabled={busy}>สร้างรหัสสังเคราะห์</button>
    </form>
    {error && <p role="alert" className="voucher-error">{error}</p>}
    {message && <p role="status" className="voucher-notice">{message}</p>}
    {newCode && <div className="voucher-once"><code>{newCode}</code><button type="button" onClick={() => void copyCode()}>คัดลอกรหัส</button></div>}
    <ul>{vouchers.map((voucher) => <li key={voucher.id}>
      <span><b>•••• {voucher.codeHint}</b><small>{voucher.redemptionCount}/{voucher.usageLimit} · {voucher.state} · หมดเขต {new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(voucher.validUntil))}</small></span>
      {voucher.state === "active" && <button type="button" disabled={busy} onClick={() => void changeState(voucher.id, "pause", voucher.revision)}>พักรหัส</button>}
      {voucher.state === "paused" && <button type="button" disabled={busy} onClick={() => void changeState(voucher.id, "resume", voucher.revision)}>เปิดรหัส</button>}
      {voucher.state !== "archived" && <button type="button" disabled={busy} onClick={() => void changeState(voucher.id, "archive", voucher.revision)}>เก็บถาวร</button>}
    </li>)}</ul>
  </section>;
}
