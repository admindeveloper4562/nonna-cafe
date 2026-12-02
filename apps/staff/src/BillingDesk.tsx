import { useEffect, useRef, useState } from "react";
import type { AdminSession, BillDetail, PaymentReceipt } from "../../../packages/contracts/src";
import {
  createPaymentEvidenceHold, disposePaymentEvidence, getBill, getBillingSessions, getPaymentEvidence, getPaymentReceipt, paymentEvidenceFileUrl,
  discountBill, refundBill, reverseBillPaymentVerification, rejectBillPayment, requestBill, reviewPaymentEvidence, setBillTip, splitBill, submitBillPayment,
  uploadPaymentEvidence, verifyBillPayment, reopenBill, releasePaymentEvidenceHold, type BillingSession, type BillingSessions,
} from "../../../src/client/billing-api";

type BillingPrintDocument =
  | { kind: "bill"; bill: BillDetail["bill"]; lines: BillDetail["lines"] }
  | { kind: "receipt"; receipt: PaymentReceipt; verificationReversed: boolean };

export function BillingDesk({ session }: { session: AdminSession }) {
  const [sessions, setSessions] = useState<BillingSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [detail, setDetail] = useState<BillDetail | null>(null);
  const [printDocument, setPrintDocument] = useState<BillingPrintDocument | null>(null);
  const [evidence, setEvidence] = useState<Awaited<ReturnType<typeof getPaymentEvidence>>["evidence"]>([]);
  const [method, setMethod] = useState<BillingSessions["acceptedPaymentMethods"][number]>("cash");
  const [acceptedPaymentMethods, setAcceptedPaymentMethods] = useState<BillingSessions["acceptedPaymentMethods"]>([]);
  const [claimBaht, setClaimBaht] = useState("");
  const [reference, setReference] = useState("");
  const [splitCount, setSplitCount] = useState("2");
  const [splitMode, setSplitMode] = useState<"equal" | "custom" | "items" | "event">("equal");
  const [customSplit, setCustomSplit] = useState("");
  const [firstPortionQuantities, setFirstPortionQuantities] = useState<Record<string, string>>({});
  const [discountBaht, setDiscountBaht] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [tipBaht, setTipBaht] = useState("0.00");
  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [refundAmountBaht, setRefundAmountBaht] = useState("");
  const [refundTipBaht, setRefundTipBaht] = useState("0.00");
  const [refundMethod, setRefundMethod] = useState<"cash" | "bank_transfer">("cash");
  const [refundReference, setRefundReference] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [confirmRefundCompleted, setConfirmRefundCompleted] = useState(false);
  const [holdReasonCode, setHoldReasonCode] = useState<"legal_review" | "dispute" | "regulatory_request" | "other">("legal_review");
  const refundRetry = useRef<{ billId: string; fingerprint: string; expectedRevision: number; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canManage = session.capabilities.includes("billing:write") || session.capabilities.includes("*");
  const canReopen = session.capabilities.includes("billing:reopen") || session.capabilities.includes("*");
  const canSubmitPayment = session.capabilities.includes("payments:submit") || session.capabilities.includes("*");
  const canVerify = session.capabilities.includes("payments:verify") || session.capabilities.includes("*");
  const canUploadEvidence = session.user.role === "staff" && session.capabilities.includes("payments:evidence:upload");
  const canReviewEvidence = session.capabilities.includes("billing:evidence:read") || session.capabilities.includes("*");
  const canDisposeEvidence = session.user.role === "owner" && (session.capabilities.includes("billing:evidence:dispose") || session.capabilities.includes("*"));
  const canReadEvidence = canUploadEvidence || canReviewEvidence;
  const selected = sessions.find((item) => item.id === selectedSessionId) ?? null;

  async function refresh(sessionId = selectedSessionId) {
    const result = await getBillingSessions();
    setSessions(result.sessions);
    setAcceptedPaymentMethods(result.acceptedPaymentMethods);
    setMethod((current) => result.acceptedPaymentMethods.includes(current)
      ? current : result.acceptedPaymentMethods[0] ?? "cash");
    const active = result.sessions.find((item) => item.id === sessionId) ?? result.sessions[0] ?? null;
    setSelectedSessionId(active?.id ?? "");
    if (active?.bill) {
      const [bill, evidenceResult] = await Promise.all([
        getBill(active.bill.id),
        canReadEvidence ? getPaymentEvidence(active.bill.id) : Promise.resolve({ evidence: [] }),
      ]);
      setDetail(bill);
      setEvidence(evidenceResult.evidence);
      setClaimBaht((bill.bill.outstandingSatang / 100).toFixed(2));
      setTipBaht((bill.bill.tipSatang / 100).toFixed(2));
    } else { setDetail(null); setEvidence([]); }
  }

  useEffect(() => {
    let active = true;
    void getBillingSessions().then((result) => {
      if (!active) return;
      setSessions(result.sessions);
      setAcceptedPaymentMethods(result.acceptedPaymentMethods);
      setMethod((current) => result.acceptedPaymentMethods.includes(current)
        ? current : result.acceptedPaymentMethods[0] ?? "cash");
      const first = result.sessions[0] ?? null;
      setSelectedSessionId(first?.id ?? "");
      if (first?.bill) void Promise.all([getBill(first.bill.id), canReadEvidence ? getPaymentEvidence(first.bill.id) : Promise.resolve({ evidence: [] })]).then(([bill, evidenceResult]) => { if (active) { setDetail(bill); setEvidence(evidenceResult.evidence); setTipBaht((bill.bill.tipSatang / 100).toFixed(2)); } }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "โหลดใบแจ้งยอดไม่ได้");
      });
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "โหลดรายการไม่ได้"); });
    return () => { active = false; };
  }, [canReadEvidence]);

  useEffect(() => { if (printDocument) window.print(); }, [printDocument]);

  async function printReceipt(paymentId: string, verificationReversed: boolean) {
    setError("");
    try { setPrintDocument({ kind: "receipt", receipt: await getPaymentReceipt(paymentId), verificationReversed }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "เปิดใบเสร็จไม่ได้"); }
  }

  async function select(item: BillingSession) {
    setSelectedSessionId(item.id);
    setDetail(null);
    setEvidence([]);
    setError("");
    setDiscountBaht("");
    setDiscountReason("");
    setRefundPaymentId(""); setRefundAmountBaht(""); setRefundTipBaht("0.00");
    setRefundReference(""); setRefundReason(""); setConfirmRefundCompleted(false);
    refundRetry.current = null;
    if (item.bill) {
      try {
        const [bill, evidenceResult] = await Promise.all([getBill(item.bill.id), canReadEvidence ? getPaymentEvidence(item.bill.id) : Promise.resolve({ evidence: [] })]);
        setDetail(bill);
        setEvidence(evidenceResult.evidence);
      }
      catch (reason) { setError(reason instanceof Error ? reason.message : "โหลดใบแจ้งยอดไม่ได้"); }
    }
  }

  async function run(action: () => Promise<unknown>, message: string): Promise<boolean> {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await refresh(); setNotice(message); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุด"); return false; }
    finally { setBusy(false); }
  }

  async function createBill() {
    if (!selected) return;
    await run(() => requestBill(selected.id, session.csrfToken, crypto.randomUUID()), "สร้างใบแจ้งยอดจากรายการสั่งซื้อที่บันทึกแล้ว");
  }

  async function reopenSelectedBill() {
    if (!selected || !detail) return;
    const confirmed = window.confirm("เปิดโต๊ะเดิมให้ลูกค้าสั่งรายการเพิ่มเติมหรือไม่? ใบแจ้งยอดเดิมจะคงอยู่และปรับเมื่อรายการใหม่ได้รับการยอมรับแล้ว");
    if (!confirmed) return;
    await run(() => reopenBill(selected.id, {
      expectedBillRevision: detail.bill.revision,
      expectedSessionRevision: selected.revision,
    }, session.csrfToken, crypto.randomUUID()), "เปิดโต๊ะให้สั่งเพิ่มแล้ว ใบแจ้งยอดเดิมจะปรับหลังรับรายการใหม่");
  }

  async function addPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    if (!acceptedPaymentMethods.includes(method)) { setError("วิธีชำระนี้ไม่ได้เปิดใช้ในนโยบายร้านที่เผยแพร่แล้ว"); return; }
    const amountSatang = parseBaht(claimBaht);
    if (amountSatang === null) { setError("กรอกจำนวนเงินบาทได้ไม่เกินสองตำแหน่งทศนิยม"); return; }
    await run(() => submitBillPayment(detail.bill.id, {
      method, claimedAmountSatang: amountSatang,
      transactionReference: method === "bank_transfer" ? reference.trim() : null,
    }, session.csrfToken, crypto.randomUUID()), "บันทึกคำขอชำระเงินเป็นรายการรอตรวจสอบ");
    setReference("");
  }

  async function uploadEvidence(paymentId: string, file: File) {
    await run(() => uploadPaymentEvidence(paymentId, file, session.csrfToken, crypto.randomUUID()), "บันทึกหลักฐานส่วนตัวเพื่อรอผู้จัดการตรวจสอบ");
  }

  async function reviewEvidence(id: string, revision: number, decision: "accepted" | "rejected") {
    await run(() => reviewPaymentEvidence(id, {
      expectedRevision: revision, decision, ...(decision === "rejected" ? { reason: "other" } : {}),
    }, session.csrfToken), decision === "accepted" ? "รับหลักฐานไว้ประกอบการตรวจสอบ" : "ปฏิเสธหลักฐานภาพนี้");
  }

  async function disposeEvidence(id: string, revision: number) {
    if (!window.confirm("ยืนยันการลบไฟล์หลักฐานที่ครบกำหนดเก็บรักษา 360 วันแล้วหรือไม่?")) return;
    await run(() => disposePaymentEvidence(id, { expectedRevision: revision, reason: "retention_period_complete" }, session.csrfToken), "ลบไฟล์และบันทึกการจัดการตามรอบเก็บรักษาแล้ว");
  }

  async function placeEvidenceHold(id: string) {
    const confirmed = window.confirm("กำหนด legal hold ให้สลิปนี้หรือไม่? ไฟล์จะยังลบไม่ได้จนกว่าจะปลด hold");
    if (!confirmed) return;
    await run(() => createPaymentEvidenceHold(id, { reasonCode: holdReasonCode }, session.csrfToken, crypto.randomUUID()), "กำหนด legal hold แล้ว");
  }

  async function releaseEvidenceHold(id: string, holdId: string, revision: number) {
    const confirmed = window.confirm("ปลด legal hold ของสลิปนี้หรือไม่?");
    if (!confirmed) return;
    await run(() => releasePaymentEvidenceHold(id, holdId, { expectedRevision: revision }, session.csrfToken), "ปลด legal hold แล้ว");
  }

  async function verifyPayment(paymentId: string, paymentRevision: number, portionId: string, amount: number,
    eventDeposit?: { receivedAmountSatang: number }) {
    if (!detail) return;
    if (eventDeposit) {
      await run(() => verifyBillPayment(paymentId, {
        expectedRevision: paymentRevision, portionId, amountSatang: amount,
        tipSatang: 0, receivedAmountSatang: eventDeposit.receivedAmountSatang,
      }, session.csrfToken), "จัดสรรมัดจำที่พักไว้เข้ากับส่วนงานเลี้ยงและออกใบเสร็จ");
      return;
    }
    const tipRemaining = detail.bill.tipSatang - detail.bill.tipPaidSatang;
    const tipInput = tipRemaining > 0 ? window.prompt("ทิปที่รับพร้อมยอดนี้ (บาท)", "0.00") : "0.00";
    if (tipInput === null) return;
    const tipSatang = parseBaht(tipInput ?? "0");
    if (tipSatang === null || tipSatang > tipRemaining) { setError("ทิปที่จัดสรรไม่ถูกต้อง"); return; }
    const received = parseBaht(window.prompt("ยอดที่รับจริง (บาท)", ((amount + tipSatang) / 100).toFixed(2)) ?? "");
    if (received === null) return;
    await run(() => verifyBillPayment(paymentId, {
      expectedRevision: paymentRevision, portionId, amountSatang: amount,
      tipSatang, receivedAmountSatang: received,
    }, session.csrfToken), "ยืนยันยอดที่รับแล้ว ระบบปรับยอดคงเหลือจากฐานข้อมูล");
  }

  async function splitSelected() {
    if (!detail) return;
    if (splitMode === "event") {
      const eventIds = [...new Set(detail.lines.flatMap((line) => line.privateEventId ? [line.privateEventId] : []))];
      if (eventIds.length !== 1) { setError("ไม่พบรายการพรีออเดอร์ของงานเลี้ยงที่แยกได้ครบถ้วน"); return; }
      await run(() => splitBill(detail.bill.id, {
        mode: "event", expectedRevision: detail.bill.revision, privateEventId: eventIds[0]!,
      }, session.csrfToken), "แยกรายการงานเลี้ยงออกจากรายการอื่นในบิลเดียว");
      return;
    }
    if (splitMode === "items" && detail.bill.discountSatang > 0) {
      setError("หลังให้ส่วนลด ให้แบ่งยอดแบบเท่ากันหรือกำหนดยอดเอง");
      return;
    }
    if (splitMode === "equal") {
      const parts = Number(splitCount);
      await run(() => splitBill(detail.bill.id, { mode: "equal", expectedRevision: detail.bill.revision, parts }, session.csrfToken), "แบ่งยอดเท่ากันโดยคงยอดรวมทุกสตางค์");
      return;
    }
    if (splitMode === "custom") {
      const amountsSatang = customSplit.split(",").map(parseBaht);
      if (amountsSatang.length < 2 || amountsSatang.some((amount) => amount === null)) {
        setError("กรอกยอดอย่างน้อย 2 ส่วน คั่นด้วยเครื่องหมายจุลภาค และไม่เกิน 2 ตำแหน่งทศนิยม");
        return;
      }
      await run(() => splitBill(detail.bill.id, {
        mode: "custom", expectedRevision: detail.bill.revision, amountsSatang: amountsSatang as number[],
      }, session.csrfToken), "บันทึกยอดแบ่งเองโดยคงยอดรวมทุกสตางค์");
      return;
    }
    const portions: Array<{ label: string; lines: Array<{ lineId: string; quantity: number }> }> = [
      { label: "ส่วนที่ 1", lines: [] }, { label: "ส่วนที่ 2", lines: [] },
    ];
    for (const [index, line] of detail.lines.entries()) {
      const firstQuantity = Number(firstPortionQuantities[line.id] ?? (index === 0 ? String(line.quantity) : "0"));
      if (!Number.isInteger(firstQuantity) || firstQuantity < 0 || firstQuantity > line.quantity) {
        setError("ตรวจจำนวนรายการในส่วนที่ 1 อีกครั้ง");
        return;
      }
      if (firstQuantity > 0) portions[0]!.lines.push({ lineId: line.id, quantity: firstQuantity });
      const secondQuantity = line.quantity - firstQuantity;
      if (secondQuantity > 0) portions[1]!.lines.push({ lineId: line.id, quantity: secondQuantity });
    }
    if (!portions[0]!.lines.length || !portions[1]!.lines.length) {
      setError("การแบ่งตามรายการต้องมีอย่างน้อยหนึ่งชิ้นในแต่ละส่วน");
      return;
    }
    await run(() => splitBill(detail.bill.id, { mode: "items", expectedRevision: detail.bill.revision, portions }, session.csrfToken), "แบ่งรายการเป็นสองส่วนโดยคงจำนวนและยอดรวม");
  }

  async function applyDiscount() {
    if (!detail) return;
    const amountSatang = parseBaht(discountBaht);
    if (amountSatang === null || amountSatang < 1 || !discountReason.trim()) {
      setError("กรอกส่วนลดเป็นจำนวนเงินบาทและระบุเหตุผล");
      return;
    }
    await run(async () => {
      await discountBill(detail.bill.id, { expectedRevision: detail.bill.revision, amountSatang, reason: discountReason.trim() },
        session.csrfToken, crypto.randomUUID());
      setDiscountBaht("");
      setDiscountReason("");
      setSplitMode("equal");
    }, "บันทึกส่วนลดพร้อมประวัติผู้ดำเนินการแล้ว");
  }

  async function updateTip() {
    if (!detail) return;
    const amountSatang = parseBaht(tipBaht);
    if (amountSatang === null) { setError("กรอกทิปได้ไม่เกินสองตำแหน่งทศนิยม"); return; }
    await run(() => setBillTip(detail.bill.id, {
      expectedBillRevision: detail.bill.revision,
      expectedTipRevision: detail.bill.tipRevision,
      amountSatang,
    }, session.csrfToken), "บันทึกทิปแยกจากยอดอาหารและเครื่องดื่ม");
  }

  async function submitRefund(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const amountSatang = parseBaht(refundAmountBaht);
    const tipSatang = parseBaht(refundTipBaht);
    const transactionReference = refundMethod === "bank_transfer" ? refundReference.trim() : null;
    if (!refundPaymentId || amountSatang === null || tipSatang === null || amountSatang + tipSatang < 1
      || !refundReason.trim() || !confirmRefundCompleted || (refundMethod === "bank_transfer" && !transactionReference)) {
      setError("ตรวจยอดคืนเงิน วิธีคืนเงิน เหตุผล และยืนยันว่าคืนเงินจริงเสร็จแล้ว");
      return;
    }
    const payload = {
      paymentId: refundPaymentId, amountSatang, tipSatang, method: refundMethod, transactionReference,
      reason: refundReason.trim(), confirmCompleted: true as const,
    };
    if (await run(async () => {
      const fingerprint = await refundFingerprint(payload);
      const retryKey = `nonna:refund:${detail.bill.id}`;
      const stored = readRefundRetry(retryKey);
      const previous = stored?.fingerprint === fingerprint ? stored
        : refundRetry.current?.billId === detail.bill.id && refundRetry.current.fingerprint === fingerprint ? refundRetry.current : null;
      const retry = previous ?? { fingerprint, expectedRevision: detail.bill.revision, key: crypto.randomUUID() };
      refundRetry.current = { billId: detail.bill.id, ...retry };
      writeRefundRetry(retryKey, retry);
      return refundBill(detail.bill.id, { ...payload, expectedRevision: retry.expectedRevision }, session.csrfToken, retry.key);
    }, "บันทึกการคืนเงินที่ทำเสร็จแล้วและปรับยอดตามประวัติการชำระ")) {
      refundRetry.current = null;
      removeRefundRetry(`nonna:refund:${detail.bill.id}`);
      setRefundPaymentId(""); setRefundAmountBaht(""); setRefundTipBaht("0.00");
      setRefundReference(""); setRefundReason(""); setConfirmRefundCompleted(false);
    }
  }

  async function reverseVerification(paymentId: string) {
    if (!detail) return;
    const reason = window.prompt("เหตุผลที่ยืนยันรายการนี้ผิดพลาด");
    if (!reason?.trim()) return;
    if (!window.confirm("บันทึกการกลับรายการยืนยันที่ผิดพลาดหรือไม่? เป็นการแก้บัญชีแบบไม่ใช่การคืนเงินจริง ยอดใบแจ้งยอดเดิมและใบเสร็จเดิมจะไม่ถูกแก้ไข")) return;
    await run(() => reverseBillPaymentVerification(detail.bill.id, {
      expectedRevision: detail.bill.revision, paymentId, reason: reason.trim(), confirmIncorrectVerification: true,
    }, session.csrfToken, `verification-reversal-${paymentId}`), "กลับรายการยืนยันที่ผิดพลาดแล้ว โดยเก็บประวัติการชำระและใบเสร็จเดิมไว้");
  }

  return <section className="staff-billing" aria-labelledby="billing-title">
    <header className="staff-heading"><div><p className="staff-eyebrow">BILLING · LOCAL SYNTHETIC</p><h1 id="billing-title">ใบแจ้งยอดและการชำระเงิน</h1></div>
      <button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void refresh()}>โหลดข้อมูลล่าสุด</button></header>
    <p className="staff-billing__notice">ข้อมูลสังเคราะห์สำหรับพัฒนาเท่านั้น · ใบแจ้งยอดจะล็อกการสั่งเพิ่มของโต๊ะจนกว่าพนักงานจะจัดการตามขั้นตอน</p>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="staff-success" role="status">{notice}</p>}
    {printDocument && <article className="staff-billing__print-document" aria-hidden="true"
      style={printDocument.kind === "receipt" && printDocument.receipt.snapshot.issuer.paperWidthMm
        ? { width: `min(${printDocument.receipt.snapshot.issuer.paperWidthMm}mm, 100%)` } : undefined}>
      {printDocument.kind === "bill" ? <>
        <h1>ใบแจ้งยอด</h1><p>{printDocument.bill.reference}</p><p>เอกสารสังเคราะห์สำหรับพัฒนา · ไม่ใช่ใบกำกับภาษี</p>
        {printDocument.lines.map((line) => <div className="staff-billing__print-line" key={line.id}>
          <span>{line.name}<small>{line.quantity} × {money(line.unitPriceSatang)}{line.optionChoices.length > 0 && ` · ${formatOptionChoices(line.optionChoices)}`}</small></span><b>{money(line.totalSatang)}</b>
        </div>)}
        <dl><div><dt>ยอดรายการ</dt><dd>{money(printDocument.bill.subtotalSatang)}</dd></div>
          <div><dt>ส่วนลด</dt><dd>{money(printDocument.bill.discountSatang)}</dd></div>
          <div><dt>ยอดอาหารและเครื่องดื่ม</dt><dd>{money(printDocument.bill.totalSatang)}</dd></div>
          <div><dt>ทิป</dt><dd>{money(printDocument.bill.tipSatang)}</dd></div>
          <div><dt>ชำระแล้ว</dt><dd>{money(printDocument.bill.paidSatang + printDocument.bill.tipPaidSatang)}</dd></div>
          <div><dt>คงเหลือ</dt><dd>{money(printDocument.bill.outstandingSatang + printDocument.bill.tipSatang - printDocument.bill.tipPaidSatang)}</dd></div>
        </dl>
      </> : <>
        <h1>{printDocument.verificationReversed ? "ใบเสร็จเดิม · กลับรายการยืนยันแล้ว" : "ใบเสร็จรับเงิน"}</h1><p>{printDocument.receipt.receiptReference}</p>
        {printDocument.verificationReversed && <p role="status">สำเนาประวัติเท่านั้น · การยืนยันนี้ถูกกลับรายการแล้ว ไม่ใช่หลักฐานยืนยันยอดชำระปัจจุบัน</p>}
        <p>เอกสารสังเคราะห์สำหรับพัฒนา · ไม่ใช่ใบกำกับภาษี</p>
        {printDocument.receipt.snapshot.issuer.displayNameTh && <p>{printDocument.receipt.snapshot.issuer.displayNameTh}</p>}
        {printDocument.receipt.snapshot.issuer.displayNameEn && <p>{printDocument.receipt.snapshot.issuer.displayNameEn}</p>}
        {printDocument.receipt.snapshot.issuer.addressTh && <p>{printDocument.receipt.snapshot.issuer.addressTh}</p>}
        {printDocument.receipt.snapshot.issuer.addressEn && <p>{printDocument.receipt.snapshot.issuer.addressEn}</p>}
        <p>ใบแจ้งยอด {printDocument.receipt.snapshot.bill.reference}</p>
        <p>{new Date(printDocument.receipt.issuedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</p>
        {printDocument.receipt.snapshot.lines.map((line, index) => <div className="staff-billing__print-line" key={`${index}-${line.name}`}>
          <span>{line.name}<small>{line.quantity} × {money(line.unitPriceSatang)}{line.optionChoices.length > 0 && ` · ${formatOptionChoices(line.optionChoices)}`}</small></span><b>{money(line.totalSatang)}</b>
        </div>)}
        <dl><div><dt>ยอดรายการ</dt><dd>{money(printDocument.receipt.snapshot.bill.subtotalSatang)}</dd></div>
          <div><dt>ส่วนลด</dt><dd>{money(printDocument.receipt.snapshot.bill.discountSatang)}</dd></div>
          <div><dt>วิธีชำระ</dt><dd>{printDocument.receipt.snapshot.payment.method === "cash" ? "เงินสด" : "โอน"}</dd></div>
          <div><dt>รับชำระในครั้งนี้</dt><dd>{money(printDocument.receipt.snapshot.payment.billAmountSatang)}</dd></div>
          <div><dt>ทิป</dt><dd>{money(printDocument.receipt.snapshot.payment.tipSatang)}</dd></div>
          <div><dt>ยอดรับ</dt><dd>{money(printDocument.receipt.snapshot.payment.receivedAmountSatang)}</dd></div>
          <div><dt>เงินทอน</dt><dd>{money(printDocument.receipt.snapshot.payment.changeSatang)}</dd></div>
        </dl>
      </>}
    </article>}
    <div className="staff-billing__layout">
      <nav className="staff-billing__sessions" aria-label="โต๊ะที่กำลังให้บริการ">
        <h2>รอบบริการที่เปิดอยู่</h2>
        {sessions.length === 0 && <p className="staff-billing__empty">ไม่มีรอบบริการที่เปิดอยู่</p>}
        {sessions.map((item) => <button key={item.id} type="button" className={`staff-billing__session${item.id === selectedSessionId ? " is-selected" : ""}`}
          aria-current={item.id === selectedSessionId ? "true" : undefined} onClick={() => void select(item)}>
          <b>{item.tables.map((table) => table.displayId).join(" + ")}</b>
          <span>{item.partySize} คน · {item.tables.map((table) => table.zoneName).join(", ")}</span>
          {item.bill ? <span className={`staff-state staff-state--${item.bill.status}`}>{billStatus(item.bill.status)} · คงเหลือ {money(item.bill.totalSatang - item.bill.paidSatang)}</span>
            : <span className="staff-state staff-state--pending">ยังไม่มีใบแจ้งยอด</span>}
        </button>)}
      </nav>
      <section className="staff-billing__detail" aria-labelledby="bill-detail-title">
        {!selected && <div className="staff-billing__empty"><h2 id="bill-detail-title">ยังไม่มีรอบบริการ</h2><p>เปิดโต๊ะและบันทึกรายการก่อนจึงจะสร้างใบแจ้งยอดได้</p></div>}
        {selected && !selected.bill && <div className="staff-billing__empty"><p className="staff-eyebrow">{selected.tables.map((table) => table.displayId).join(" + ")}</p><h2 id="bill-detail-title">ยังไม่ได้เรียกเก็บเงิน</h2><p>การสร้างใบแจ้งยอดจะยึดรายการสั่งซื้อที่บันทึกแล้วและปิดรับรายการใหม่จาก QR</p>
          <button className="staff-button" type="button" disabled={busy || !session.capabilities.includes("billing:request") && !session.capabilities.includes("*")} onClick={() => void createBill()}>ออกใบแจ้งยอด</button></div>}
        {detail && <>
          <div className="staff-billing__bill-heading"><div><p className="staff-eyebrow">{detail.bill.reference} · {selected?.tables.map((table) => table.displayId).join(" + ") ?? ""}</p><h2 id="bill-detail-title">{billStatus(detail.bill.status)}</h2></div><span className={`staff-state staff-state--${detail.bill.status}`}>{detail.bill.status === "settled" ? "ชำระครบแล้ว" : `ยอดคงเหลือ ${money(detail.bill.outstandingSatang)}`}</span><button className="staff-button staff-button--quiet" type="button" onClick={() => setPrintDocument({ kind: "bill", bill: detail.bill, lines: detail.lines })}>พิมพ์ใบแจ้งยอด</button></div>
          {canReopen && selected && detail.bill.status === "outstanding" && detail.bill.paidSatang === 0
            && detail.payments.length === 0 && detail.adjustments.length === 0
            && selected.tables.every((table) => table.status === "paying") && <div className="staff-billing__reopen">
              <p>หากต้องการรับรายการเพิ่มก่อนชำระ ให้เปิดโต๊ะเดิมอีกครั้ง ใบแจ้งยอดและรายการที่บันทึกไว้จะไม่ถูกแทนที่</p>
              <button className="staff-button" type="button" disabled={busy} onClick={() => void reopenSelectedBill()}>เปิดโต๊ะให้สั่งเพิ่ม</button>
            </div>}
          <dl className="staff-billing__totals"><div><dt>ยอดรายการ</dt><dd>{money(detail.bill.subtotalSatang)}</dd></div><div><dt>ส่วนลด</dt><dd>{money(detail.bill.discountSatang)}</dd></div><div><dt>ทิป (แยกจากยอดอาหาร)</dt><dd>{money(detail.bill.tipSatang)}</dd></div><div><dt>รับชำระแล้ว</dt><dd>{money(detail.bill.paidSatang)}</dd></div><div className="is-total"><dt>ยอดคงเหลือ</dt><dd>{money(detail.bill.outstandingSatang + detail.bill.tipSatang - detail.bill.tipPaidSatang)}</dd></div></dl>
          {canManage && detail.adjustments.length > 0 && <div className="staff-billing__items"><h3>ประวัติการปรับยอด</h3>{detail.adjustments.map((adjustment) => <p key={adjustment.id}><b>ส่วนลด {money(adjustment.amountSatang)}</b> · {adjustment.reason} · {adjustment.actorId} · {new Date(adjustment.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</p>)}</div>}
          {canVerify && <div className="staff-billing__items"><h3>ประวัติการคืนเงิน</h3>
            {detail.refunds.length === 0 && <p>ยังไม่มีรายการคืนเงิน</p>}
            {detail.refunds.map((refund) => <p key={refund.id}><b>{refund.method === "cash" ? "คืนเงินสด" : "คืนเงินโอน"} · {money(refund.amountSatang + refund.tipSatang)}</b> · {refund.reason} · {refund.actorId}{refund.transactionReference ? ` · อ้างอิง ${refund.transactionReference}` : ""} · {new Date(refund.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</p>)}
          </div>}
          {canVerify && <div className="staff-billing__items"><h3>ประวัติการแก้การยืนยัน</h3>
            <p>เหตุผลที่บันทึกเป็นข้อมูลจากผู้จัดการ ระบบไม่ได้ตรวจสอบธุรกรรมกับธนาคารหรือผู้ให้บริการชำระเงิน</p>
            {detail.paymentVerificationReversals.length === 0 && <p>ยังไม่มีการกลับรายการยืนยัน</p>}
            {detail.paymentVerificationReversals.map((reversal) => <p key={reversal.id}><b>กลับรายการยืนยัน · {money(reversal.amountSatang + reversal.tipSatang)}</b> · ไม่ใช่การคืนเงินจริง · {reversal.reason} · {reversal.actorId} · {new Date(reversal.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</p>)}
          </div>}
          <div className="staff-billing__items"><h3>รายการในใบแจ้งยอด</h3>{detail.lines.map((line) => <div className="staff-billing__line" key={line.id}><span><b>{line.name}</b><small>{line.privateEventId ? "งานเลี้ยง · " : ""}{line.quantity} × {money(line.unitPriceSatang)}{line.optionChoices.length ? ` · ${line.optionChoices.map((choice) => choice.name).join(", ")}` : ""}{line.takeaway ? " · กลับบ้าน" : ""}{line.specialInstructions ? ` · ${line.specialInstructions}` : ""}</small></span><b>{money(line.totalSatang)}</b></div>)}</div>
          {detail.portions.length > 1 && <div className="staff-billing__items"><h3>ส่วนแบ่งยอด</h3>{detail.portions.map((portion) => <p key={portion.id}>ส่วนที่ {portion.position}{portion.privateEventId ? " · งานเลี้ยง" : ""}: {money(portion.amountSatang)} · คงเหลือ {money(portion.outstandingSatang)}</p>)}</div>}
          {canManage && detail.bill.status === "outstanding" && detail.bill.paidSatang === 0 && <div className="staff-billing__tools"><label>รูปแบบการแบ่ง<select value={splitMode} onChange={(event) => setSplitMode(event.target.value as typeof splitMode)}><option value="equal">เท่ากัน</option><option value="custom">กำหนดยอดเอง</option><option value="items">แบ่งตามรายการ</option>{detail.lines.some((line) => line.privateEventId) && <option value="event">แยกรายการงานเลี้ยง</option>}</select></label>
            {splitMode === "equal" && <label>จำนวนส่วน<select value={splitCount} onChange={(event) => setSplitCount(event.target.value)}><option value="2">2 ส่วน</option><option value="3">3 ส่วน</option><option value="4">4 ส่วน</option><option value="5">5 ส่วน</option></select></label>}
            {splitMode === "custom" && <label>ยอดต่อส่วน (บาท คั่นด้วย ,)<input inputMode="decimal" value={customSplit} onChange={(event) => setCustomSplit(event.target.value)} placeholder="120.00, 85.50" /></label>}
            {splitMode === "items" && <fieldset className="staff-billing__item-split"><legend>จำนวนในส่วนที่ 1 · ที่เหลืออยู่ส่วนที่ 2</legend>{detail.lines.map((line, index) => <label key={line.id}>{line.name}{line.optionChoices.length ? ` · ${line.optionChoices.map((choice) => choice.name).join(", ")}` : ""} · {line.quantity} ชิ้น<input aria-label={`จำนวน ${line.name} ในส่วนที่ 1`} type="number" inputMode="numeric" min="0" max={line.quantity} value={firstPortionQuantities[line.id] ?? (index === 0 ? String(line.quantity) : "0")} onChange={(event) => setFirstPortionQuantities((current) => ({ ...current, [line.id]: event.target.value }))} /></label>)}</fieldset>}
            {splitMode === "items" && detail.bill.discountSatang > 0 && <p role="status">แบ่งตามรายการใช้ราคาก่อนส่วนลดไม่ได้ โปรดเลือกแบ่งเท่ากันหรือกำหนดยอดเอง</p>}
            {splitMode === "event" && detail.bill.discountSatang > 0 && <p role="status">ต้องแยกรายการงานเลี้ยงก่อนบันทึกส่วนลด เพื่อคงการจัดสรรยอดตามรายการอย่างถูกต้อง</p>}
            <button className="staff-button staff-button--quiet" type="button" disabled={busy || detail.payments.length > 0 || ((splitMode === "items" || splitMode === "event") && detail.bill.discountSatang > 0)} onClick={() => void splitSelected()}>บันทึกการแบ่งยอด</button>
            {detail.payments.length === 0 && detail.bill.status === "outstanding" && detail.bill.totalSatang > 0 && <><label>ส่วนลด (บาท)<input inputMode="decimal" value={discountBaht} onChange={(event) => setDiscountBaht(event.target.value)} placeholder="เช่น 20.00" /></label><label>เหตุผลส่วนลด<input value={discountReason} onChange={(event) => setDiscountReason(event.target.value)} maxLength={300} /></label><button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void applyDiscount()}>บันทึกส่วนลด</button></>}
            <label>ทิป (บาท)<input inputMode="decimal" value={tipBaht} onChange={(event) => setTipBaht(event.target.value)} /></label><button className="staff-button staff-button--quiet" type="button" disabled={busy || detail.payments.some((payment) => payment.status === "verified")} onClick={() => void updateTip()}>บันทึกทิป</button></div>}
          {canSubmitPayment && detail.bill.status !== "settled" && <form className="staff-billing__payment-form" onSubmit={(event) => void addPayment(event)}>
            <h3>บันทึกวิธีชำระ</h3>{acceptedPaymentMethods.length > 0
              ? <label>วิธีชำระ<select value={method} onChange={(event) => setMethod(event.target.value as BillingSessions["acceptedPaymentMethods"][number])}>
                {acceptedPaymentMethods.includes("cash") && <option value="cash">เงินสด</option>}
                {acceptedPaymentMethods.includes("bank_transfer") && <option value="bank_transfer">โอน / PromptPay</option>}
              </select></label>
              : <p role="status">ยังไม่มีวิธีชำระที่เปิดใช้ กรุณาให้เจ้าของกำหนดและเผยแพร่นโยบายก่อน</p>}
            <label>ยอดที่แจ้งชำระ (บาท)<input inputMode="decimal" value={claimBaht} onChange={(event) => setClaimBaht(event.target.value)} required /></label>
            {acceptedPaymentMethods.includes("bank_transfer") && method === "bank_transfer" && <label>เลขอ้างอิงธุรกรรม<input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={120} required /></label>}
            <p>รายการนี้จะรอผู้จัดการตรวจสอบยอดเงินจริงก่อนบันทึกการชำระ</p><button className="staff-button" type="submit" disabled={busy || !acceptedPaymentMethods.includes(method)}>บันทึกรายการรอตรวจสอบ</button>
          </form>}
          {canVerify && detail.payments.some((payment) => payment.status === "verified") && <form className="staff-billing__payment-form" onSubmit={(event) => void submitRefund(event)}>
            <h3>คืนเงินหลังยืนยันการคืนเงินจริงแล้วเท่านั้น</h3>
            <p>ระบบจะบันทึกการปรับยอดเมื่อยืนยันว่าคืนเงินให้ลูกค้าเสร็จแล้วเท่านั้น การอัปโหลดสลิปไม่ถือเป็นหลักฐานว่าได้รับหรือคืนเงินแล้ว</p>
            {detail.payments.some((payment) => payment.status === "pending") && <p role="status">จัดการรายการชำระเงินที่รอตรวจสอบก่อนคืนเงิน</p>}
            <label>รายการชำระเงินที่คืน<select required value={refundPaymentId} onChange={(event) => {
              const id = event.target.value;
              setRefundPaymentId(id);
              const payment = detail.payments.find((entry) => entry.id === id);
              if (payment) setRefundMethod(payment.method);
            }}><option value="">เลือกยอดที่ยืนยันแล้ว</option>{detail.payments.filter((payment) => payment.status === "verified").map((payment) => <option key={payment.id} value={payment.id}>{payment.method === "cash" ? "เงินสด" : "โอน"} · รับจริง {money(payment.receivedAmountSatang ?? 0)}</option>)}</select></label>
            <label>คืนยอดอาหารและเครื่องดื่ม (บาท)<input inputMode="decimal" value={refundAmountBaht} onChange={(event) => setRefundAmountBaht(event.target.value)} required placeholder="0.00" /></label>
            <label>คืนทิป (บาท)<input inputMode="decimal" value={refundTipBaht} onChange={(event) => setRefundTipBaht(event.target.value)} required /></label>
            <label>วิธีคืนเงินจริง<select value={refundMethod} onChange={(event) => setRefundMethod(event.target.value as "cash" | "bank_transfer")}><option value="cash">เงินสด</option><option value="bank_transfer">โอน / PromptPay</option></select></label>
            {refundMethod === "bank_transfer" && <label>เลขอ้างอิงการคืนเงิน<input value={refundReference} onChange={(event) => setRefundReference(event.target.value)} maxLength={120} required /></label>}
            <label>เหตุผลการคืนเงิน<input value={refundReason} onChange={(event) => setRefundReason(event.target.value)} maxLength={300} required /></label>
            <label className="staff-billing__refund-confirm"><input type="checkbox" checked={confirmRefundCompleted} onChange={(event) => setConfirmRefundCompleted(event.target.checked)} required /><span>ยืนยันว่าคืนเงินจริงเสร็จแล้ว</span></label>
            <button className="staff-button" type="submit" disabled={busy || detail.payments.some((payment) => payment.status === "pending")}>บันทึกการคืนเงินที่เสร็จแล้ว</button>
          </form>}
          <div className="staff-billing__items"><h3>ประวัติการรับชำระ</h3>
            {detail.payments.length === 0 && <p>ยังไม่มีรายการชำระเงิน</p>}
            {detail.payments.map((payment) => {
              const itemEvidence = evidence.find((entry) => entry.paymentId === payment.id);
              const availablePortions = payment.privateEventDepositId
                ? detail.portions.filter((portion) => portion.privateEventId === payment.privateEventId && portion.outstandingSatang > 0)
                : detail.portions.filter((portion) => portion.outstandingSatang > 0);
              return <div className="staff-billing__payment" key={payment.id}><span><b>{payment.method === "cash" ? "เงินสด" : "โอน"} · {paymentStatus(payment.status)}</b><small>{canVerify && payment.transactionReference ? `อ้างอิง ${payment.transactionReference} · ` : ""}แจ้ง {money(payment.claimedAmountSatang)}{payment.receivedAmountSatang !== null ? ` · รับจริง ${money(payment.receivedAmountSatang)} · เงินทอน ${money(payment.changeSatang)}` : ""}{payment.rejectionReason ? ` · ${payment.rejectionReason}` : ""}</small></span>
                {payment.privateEventDepositId && <small>มัดจำงานเลี้ยงที่รับและตรวจแล้วก่อนหน้า · จัดสรรได้เฉพาะส่วนงานเลี้ยง · ไม่รับเงินซ้ำ</small>}
                {payment.verificationReversed && <small role="status">ยกเลิกผลการยืนยันที่ผิดพลาดแล้ว · เป็นการแก้บัญชีที่ไม่ใช่การคืนเงินจริง · ใบเสร็จเดิมยังคงเดิม</small>}
                {payment.status === "verified" && payment.receiptReference && <button className="staff-button staff-button--quiet" type="button" onClick={() => void printReceipt(payment.id, payment.verificationReversed)}>{payment.verificationReversed ? "เปิดประวัติใบเสร็จเดิม" : "พิมพ์ใบเสร็จ"} {payment.receiptReference}</button>}
                {canVerify && payment.status === "verified" && !payment.privateEventDepositId && !payment.verificationReversed && <button className="staff-button staff-button--quiet" type="button" disabled={busy || detail.payments.some((entry) => entry.status === "pending")} onClick={() => void reverseVerification(payment.id)}>กลับรายการยืนยันที่ผิดพลาด (ไม่ใช่การคืนเงิน)</button>}
                {canVerify && payment.status === "pending" && payment.privateEventDepositId && <div className="staff-billing__payment-actions"><button className="staff-button" type="button" disabled={busy || availablePortions.length !== 1 || payment.depositReceivedAmountSatang === null} onClick={() => { const portion = availablePortions[0]; if (portion && payment.depositReceivedAmountSatang !== null) void verifyPayment(payment.id, payment.revision, portion.id, payment.claimedAmountSatang, { receivedAmountSatang: payment.depositReceivedAmountSatang }); }}>ยืนยันจัดสรรมัดจำ</button></div>}
                {canVerify && payment.status === "pending" && !payment.privateEventDepositId && <div className="staff-billing__payment-actions"><select aria-label={`เลือกส่วนของใบแจ้งยอดสำหรับ ${payment.id}`} id={`portion-${payment.id}`} defaultValue={availablePortions[0]?.id ?? ""}>{availablePortions.map((portion) => <option key={portion.id} value={portion.id}>ส่วน {portion.position} · {money(portion.outstandingSatang)}</option>)}</select><button className="staff-button" type="button" disabled={busy} onClick={() => { const id = (document.getElementById(`portion-${payment.id}`) as HTMLSelectElement | null)?.value; const portion = detail.portions.find((item) => item.id === id); if (portion) void verifyPayment(payment.id, payment.revision, portion.id, Math.min(payment.claimedAmountSatang, portion.outstandingSatang)); }}>ตรวจและยืนยัน</button><button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => { const reason = window.prompt("เหตุผลที่ปฏิเสธรายการ"); if (reason?.trim()) void run(() => rejectBillPayment(payment.id, { expectedRevision: payment.revision, reason: reason.trim() }, session.csrfToken), "ปฏิเสธรายการชำระแล้ว"); }}>ปฏิเสธ</button></div>}
                {payment.method === "bank_transfer" && payment.status === "pending" && !payment.privateEventDepositId && canUploadEvidence && !itemEvidence && <label className="staff-billing__evidence-upload">แนบสลิปโอน (JPEG, PNG หรือ WebP ไม่เกิน 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void uploadEvidence(payment.id, file); }} /></label>}
                {itemEvidence && <div className="staff-billing__evidence"><p><b>หลักฐานส่วนตัว</b> · {evidenceStatus(itemEvidence.status)} · {Math.ceil(itemEvidence.byteSize / 1024)} KB</p>
                  {canReviewEvidence && <><a href={paymentEvidenceFileUrl(itemEvidence.id)} target="_blank" rel="noreferrer">เปิดภาพสำหรับผู้ตรวจสอบ</a><img src={paymentEvidenceFileUrl(itemEvidence.id)} alt="ภาพหลักฐานการโอนเงินส่วนตัว" loading="lazy" /></>}
                  {canReviewEvidence && itemEvidence.status === "pending" && <div className="staff-billing__payment-actions"><button className="staff-button" type="button" disabled={busy} onClick={() => void reviewEvidence(itemEvidence.id, itemEvidence.revision, "accepted")}>รับหลักฐาน</button><button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void reviewEvidence(itemEvidence.id, itemEvidence.revision, "rejected")}>ปฏิเสธภาพ</button></div>}
                  {itemEvidence.activeLegalHold && <p role="status">ไฟล์อยู่ภายใต้ legal hold</p>}
                  {canDisposeEvidence && itemEvidence.activeLegalHold && <button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void releaseEvidenceHold(itemEvidence.id, itemEvidence.activeLegalHold!.id, itemEvidence.activeLegalHold!.revision)}>ปลด legal hold</button>}
                  {canDisposeEvidence && itemEvidence.dispositionStatus === "retained" && !itemEvidence.activeLegalHold && <div className="staff-billing__payment-actions"><label>เหตุผล legal hold<select aria-label="เหตุผล legal hold" value={holdReasonCode} onChange={(event) => setHoldReasonCode(event.target.value as typeof holdReasonCode)}><option value="legal_review">ตรวจสอบทางกฎหมาย</option><option value="dispute">ข้อพิพาท</option><option value="regulatory_request">คำขอจากหน่วยงานกำกับ</option><option value="other">เหตุผลอื่น</option></select></label><button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void placeEvidenceHold(itemEvidence.id)}>กำหนด legal hold</button></div>}
                  {canDisposeEvidence && itemEvidence.retentionEligible && <button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void disposeEvidence(itemEvidence.id, itemEvidence.revision)}>จัดการไฟล์ครบกำหนดเก็บรักษา</button>}
                  {canDisposeEvidence && itemEvidence.dispositionStatus === "disposing" && <button className="staff-button staff-button--quiet" type="button" disabled={busy} onClick={() => void disposeEvidence(itemEvidence.id, itemEvidence.revision)}>ดำเนินการลบที่ค้างต่อ</button>}
                </div>}
              </div>;
            })}
          </div>
        </>}
      </section>
    </div>
  </section>;
}

function parseBaht(value: string) {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0") || 0);
  return Number.isSafeInteger(amount) ? amount : null;
}

function refundFingerprint(payload: object) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payload)))
    .then((hash) => Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join(""));
}

function readRefundRetry(key: string) {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (value && typeof value === "object" && "fingerprint" in value && "expectedRevision" in value && "key" in value
      && typeof value.fingerprint === "string" && Number.isInteger(value.expectedRevision)
      && typeof value.key === "string") return value as { fingerprint: string; expectedRevision: number; key: string };
  } catch { /* storage may be unavailable in private browsing */ }
  return null;
}

function writeRefundRetry(key: string, value: { fingerprint: string; expectedRevision: number; key: string }) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* retry remains available while this view is mounted */ }
}

function removeRefundRetry(key: string) {
  try { sessionStorage.removeItem(key); } catch { /* no persistent retry record was available */ }
}

function money(satang: number) { return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", minimumFractionDigits: 2 }).format(satang / 100); }
function formatOptionChoices(choices: Array<{ name: string; addPriceSatang: number }>) {
  return choices.map(({ name, addPriceSatang }) => `${name}${addPriceSatang ? ` (+${money(addPriceSatang)})` : ""}`).join(", ");
}
function billStatus(status: string) { return ({ outstanding: "รอชำระ", partially_paid: "ชำระบางส่วน", settled: "ชำระครบ" })[status] ?? status; }
function paymentStatus(status: string) { return ({ pending: "รอตรวจสอบ", verified: "ยืนยันแล้ว", rejected: "ปฏิเสธ" })[status] ?? status; }
function evidenceStatus(status: string) { return ({ uploading: "กำลังบันทึก", pending: "รอตรวจสอบ", accepted: "รับหลักฐานแล้ว", rejected: "ปฏิเสธภาพ" })[status] ?? status; }
