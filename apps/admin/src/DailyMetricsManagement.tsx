import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminSession, DailyMetricRecord, DailyMetricRevision, DailyMetricValues } from "../../../packages/contracts/src";
import { bahtToSatang } from "../../../src/marketing/campaign-fields";
import {
  approveDailyMetric,
  commitDailyMetricImport,
  getDailyMetrics,
  getDailyMetricRevisions,
  previewDailyMetricImport,
  saveDailyMetric,
} from "../../../src/client/daily-metrics-api";
import type { DailyMetricPreviewSchema } from "../../../packages/contracts/src";
import { PublicApiError } from "../../../src/client/public-api";
import "./daily-metrics.css";

type Preview = ReturnType<typeof DailyMetricPreviewSchema.parse>;
type FormState = Record<"date" | "revenue" | "guests" | "transactions" | "foodRevenue" | "beverageRevenue" | "adCost" | "operatingExpense" | "sourceReference", string> & {
  valueBasis: "actual" | "estimated" | "projected" | "synthetic";
  sourceType: "pos" | "accounting" | "bank" | "manual" | "other";
  verificationState: "unverified" | "verified" | "estimated";
};

const csvHeader = "business_date,revenue_satang,guests,transactions,food_revenue_satang,beverage_revenue_satang,ad_cost_satang,operating_expense_satang,value_basis,source_type,source_reference,verification_state";

export function DailyMetricsManagement({ session }: { session: AdminSession }) {
  const canRead = allowed(session, "metrics:read");
  const canWrite = allowed(session, "metrics:write");
  const [range, setRange] = useState(initialRange());
  const [records, setRecords] = useState<DailyMetricRecord[]>([]);
  const [historyDate, setHistoryDate] = useState<string | null>(null);
  const [history, setHistory] = useState<DailyMetricRevision[]>([]);
  const [form, setForm] = useState<FormState>(() => blankForm(todayBangkok()));
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);

  const reload = useCallback(async () => {
    if (!canRead) return;
    try { setRecords(await getDailyMetrics(range.from, range.to)); setError(""); }
    catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  }, [canRead, range]);

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    void getDailyMetrics(range.from, range.to).then((result) => {
      if (active) { setRecords(result); setError(""); }
    }).catch((reason: unknown) => {
      if (active) setError(message(reason));
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [canRead, range]);

  if (!canRead) return <section className="daily-metrics" aria-labelledby="daily-metrics-title">
    <h2 id="daily-metrics-title">บันทึกข้อมูลธุรกิจรายวัน</h2>
    <p role="status">บัญชีนี้ดูข้อมูลการเงินรายวันไม่ได้</p>
  </section>;

  const record = records.find((item) => item.businessDate === form.date);
  const update = (key: keyof FormState, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const toggleHistory = async (date: string) => {
    if (historyDate === date) { setHistoryDate(null); return; }
    setHistoryDate(date); setHistory([]); setBusy(true); setError("");
    try { setHistory((await getDailyMetricRevisions(date)).revisions); }
    catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  };
  const selectRecord = (item: DailyMetricRecord) => setForm({
    date: item.businessDate, revenue: baht(item.revenueSatang), guests: text(item.guests), transactions: text(item.transactions),
    foodRevenue: baht(item.foodRevenueSatang), beverageRevenue: baht(item.beverageRevenueSatang),
    adCost: baht(item.adCostSatang), operatingExpense: baht(item.operatingExpenseSatang),
    sourceReference: item.sourceReference, valueBasis: item.valueBasis, sourceType: item.sourceType,
    verificationState: item.verificationState,
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!canWrite) return;
    const values = parseForm(form);
    if (!values) { setError("ตรวจสอบจำนวนเงิน จำนวนแขก และจำนวนธุรกรรมให้เป็นจำนวนเต็มที่ไม่ติดลบ"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await saveDailyMetric(form.date, { ...values, expectedRevision: record?.currentRevision ?? 0 }, session.csrfToken);
      setNotice(`บันทึก revision ${result.record.currentRevision} แล้ว และรอการอนุมัติจากเจ้าของ`);
      await reload();
    } catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  };

  const approve = async (item: DailyMetricRecord) => {
    if (session.user.role !== "owner") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await approveDailyMetric(item.businessDate, item.currentRevision, session.csrfToken);
      setNotice(`อนุมัติข้อมูลวันที่ ${result.record.businessDate} revision ${result.record.currentRevision} แล้ว`);
      await reload();
    } catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  };

  const inspectCsv = async () => {
    if (!canWrite || !csv) return;
    setBusy(true); setError(""); setNotice(""); setPreview(null);
    try { setPreview(await previewDailyMetricImport(csv, session.csrfToken)); }
    catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  };

  const importCsv = async () => {
    if (!preview?.valid || !canWrite) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await commitDailyMetricImport(csv, preview.sha256, session.csrfToken);
      setNotice(`นำเข้า ${result.rowCount} วันแล้ว ทุกระเบียนยังรอการอนุมัติ`);
      setCsv(""); setPreview(null);
      await reload();
    } catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  };

  return <section className="daily-metrics" aria-labelledby="daily-metrics-title" aria-busy={busy}>
    <header className="daily-metrics__heading">
      <div><p className="admin-kicker">BI-003 · LOCAL FINANCIAL RECORDS</p><h2 id="daily-metrics-title">บันทึกข้อมูลธุรกิจรายวัน</h2>
        <p>บันทึกยอดตามวันที่ในประเทศไทยพร้อมที่มาและสถานะตรวจสอบ ค่าว่างหมายถึงยังไม่มีข้อมูล</p></div>
      <a className="daily-metrics__template" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvHeader + "\n")}`} download="nonna-daily-metrics-template.csv">ดาวน์โหลดแม่แบบ CSV</a>
    </header>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="daily-metrics__notice" role="status">{notice}</p>}

    <form className="daily-metrics__form" onSubmit={save}>
      <div className="daily-metrics__section-title"><div><h3>เพิ่มหรือแก้ไขหนึ่งวัน</h3><p>การแก้ไขสร้าง revision ใหม่และไม่เปลี่ยนข้อมูลที่อนุมัติไว้ก่อนหน้า</p></div>
        <span>{record ? `Revision ล่าสุด ${record.currentRevision} · อนุมัติแล้ว ${record.approvedRevision ?? "ยังไม่มี"}` : "วันใหม่ · revision 0"}</span></div>
      <label>วันที่ธุรกิจ (ไทย)<input type="date" required value={form.date} onChange={(event) => update("date", event.target.value)} /></label>
      <label>รายได้รวม (บาท)<input inputMode="decimal" placeholder="เว้นว่างเมื่อไม่ทราบ" value={form.revenue} onChange={(event) => update("revenue", event.target.value)} /></label>
      <label>จำนวนลูกค้า<input inputMode="numeric" placeholder="เว้นว่างเมื่อไม่ทราบ" value={form.guests} onChange={(event) => update("guests", event.target.value)} /></label>
      <label>จำนวนธุรกรรม<input inputMode="numeric" placeholder="เว้นว่างเมื่อไม่ทราบ" value={form.transactions} onChange={(event) => update("transactions", event.target.value)} /></label>
      <label>ค่าใช้จ่ายการตลาด (บาท)<input inputMode="decimal" placeholder="เว้นว่างเมื่อไม่ทราบ" value={form.adCost} onChange={(event) => update("adCost", event.target.value)} /></label>
      <label>รายได้อาหาร (บาท)<input inputMode="decimal" placeholder="ไม่บังคับ" value={form.foodRevenue} onChange={(event) => update("foodRevenue", event.target.value)} /></label>
      <label>รายได้เครื่องดื่ม (บาท)<input inputMode="decimal" placeholder="ไม่บังคับ" value={form.beverageRevenue} onChange={(event) => update("beverageRevenue", event.target.value)} /></label>
      <label>ค่าใช้จ่ายดำเนินงาน (บาท)<input inputMode="decimal" placeholder="ไม่บังคับ" value={form.operatingExpense} onChange={(event) => update("operatingExpense", event.target.value)} /></label>
      <label>ประเภทข้อมูล<select value={form.valueBasis} onChange={(event) => {
        const valueBasis = event.target.value as FormState["valueBasis"];
        setForm((current) => ({ ...current, valueBasis, verificationState: valueBasis === "estimated" ? "estimated" : valueBasis === "synthetic" && current.verificationState === "verified" ? "unverified" : current.verificationState }));
      }}><option value="actual">Actual · ข้อมูลจริง</option><option value="estimated">Estimated · ประมาณการ</option><option value="projected">Projected · คาดการณ์</option><option value="synthetic">Synthetic · ข้อมูลสังเคราะห์</option></select></label>
      <label>สถานะตรวจสอบ<select value={form.verificationState} onChange={(event) => update("verificationState", event.target.value)}><option value="unverified">ยังไม่ตรวจสอบ</option><option value="verified">ตรวจสอบแล้ว</option><option value="estimated">ประมาณการ</option></select></label>
      <label>ประเภทแหล่งข้อมูล<select value={form.sourceType} onChange={(event) => update("sourceType", event.target.value)}><option value="pos">POS</option><option value="accounting">บัญชี</option><option value="bank">ธนาคาร</option><option value="manual">บันทึกเอง</option><option value="other">อื่น ๆ</option></select></label>
      <label className="daily-metrics__wide">ที่มา / เลขอ้างอิง<input required maxLength={300} value={form.sourceReference} onChange={(event) => update("sourceReference", event.target.value)} placeholder="เช่น POS report 2026-11-28 (ห้ามแนบข้อมูลลูกค้า)" /></label>
      <div className="daily-metrics__actions"><button className="admin-primary-button" type="submit" disabled={!canWrite || busy}>{record ? "บันทึก revision ใหม่" : "บันทึกเป็นร่าง"}</button><button className="admin-secondary-button" type="button" disabled={busy} onClick={() => setForm(blankForm(todayBangkok()))}>ล้างแบบฟอร์ม</button></div>
      {!canWrite && <p className="daily-metrics__hint">บัญชีนี้ดูได้ แต่ไม่มีสิทธิ์แก้ไขบันทึกการเงิน</p>}
    </form>

    <section className="daily-metrics__import" aria-labelledby="daily-import-title">
      <div className="daily-metrics__section-title"><div><h3 id="daily-import-title">นำเข้าจาก CSV</h3><p>ตัวอย่างและข้อผิดพลาดแสดงก่อนบันทึก · จำกัด 100 วันต่อไฟล์</p></div><span>ไฟล์ไม่ถูกเก็บไว้</span></div>
      <label>เลือกไฟล์ CSV<input type="file" accept=".csv,text/csv" disabled={!canWrite || busy} onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        setPreview(null); setCsv(""); setError("");
        if (!file) return;
        if (file.size > 64 * 1024) { setError("ไฟล์ CSV ต้องมีขนาดไม่เกิน 64 KiB"); return; }
        try { setCsv(await file.text()); } catch { setError("อ่านไฟล์ไม่ได้ กรุณาเลือกไฟล์ CSV อีกครั้ง"); }
      }} /></label>
      <div className="daily-metrics__actions"><button className="admin-secondary-button" type="button" disabled={!csv || busy || !canWrite} onClick={() => void inspectCsv()}>ตรวจสอบก่อนนำเข้า</button>
        <button className="admin-primary-button" type="button" disabled={!preview?.valid || busy || !canWrite} onClick={() => void importCsv()}>บันทึกข้อมูลที่ตรวจสอบแล้ว</button></div>
      {preview && <div className={preview.valid ? "daily-metrics__preview" : "daily-metrics__preview is-invalid"} role="status">
        <strong>{preview.valid ? `ตรวจสอบผ่าน ${preview.rows.length} วัน` : `พบ ${preview.errors.length} รายการที่ต้องแก้ไข`}</strong>
        <p>ทุกแถวที่นำเข้าจะมี entry method = CSV และยังไม่อนุมัติจนกว่าเจ้าของจะตรวจทาน</p>
        {preview.errors.map((item, index) => <small key={`${item.row}-${item.code}-${index}`}>แถว {item.row}: {errorLabel(item.code)}</small>)}
      </div>}
      <details><summary>คอลัมน์และรูปแบบไฟล์</summary><code>{csvHeader}</code><p>ตัวเลขใช้หน่วยสตางค์; ช่องว่างคือไม่ทราบ; วันที่ใช้ YYYY-MM-DD ตามเวลาไทย</p></details>
    </section>

    <section className="daily-metrics__records" aria-labelledby="daily-records-title">
      <div className="daily-metrics__section-title"><div><h3 id="daily-records-title">ระเบียนรายวัน</h3><p>รายการทั้งหมดเป็นข้อมูลภายในและไม่แสดงบนเว็บไซต์สาธารณะ</p></div><button className="admin-secondary-button" type="button" disabled={busy} onClick={() => { setBusy(true); void reload(); }}>โหลดใหม่</button></div>
      <form className="daily-metrics__range" onSubmit={(event) => { event.preventDefault(); setBusy(true); void reload(); }}><label>ตั้งแต่<input type="date" value={range.from} max={range.to} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} /></label><label>ถึง<input type="date" value={range.to} min={range.from} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} /></label><button className="admin-secondary-button" type="submit" disabled={busy}>แสดงช่วงนี้</button></form>
      {records.length === 0 ? <p className="daily-metrics__empty">ไม่มีระเบียนในช่วงวันที่นี้</p> : <div className="daily-metrics__record-list">{records.map((item) => <article className="daily-metrics__record" key={item.businessDate}>
        <div><strong>{item.businessDate}</strong><span className={`daily-metrics__badge ${item.approvalState === "approved" ? "is-approved" : "is-pending"}`}>{item.approvalState === "approved" ? "อนุมัติแล้ว" : "รออนุมัติ"}</span>
          <p>{item.valueBasis} · {item.verificationState} · {item.entryMethod === "csv_import" ? "นำเข้าจาก CSV" : "กรอกด้วยมือ"}</p>
          <small>{item.completeness === "complete" ? "ข้อมูลหลักครบ" : "ข้อมูลบางส่วนยังไม่ทราบ"} · revision {item.currentRevision} · แหล่งข้อมูล: {item.sourceType}</small>
          <small>รายได้ {formatBaht(item.revenueSatang)} · ลูกค้า {text(item.guests)} · ธุรกรรม {text(item.transactions)} · การตลาด {formatBaht(item.adCostSatang)}</small>
          <small>ที่มา: {item.sourceReference}</small>
          {item.approvedRevision !== null && item.approvedRevision !== item.currentRevision && <small>ยังใช้ข้อมูลที่อนุมัติ revision {item.approvedRevision} จนกว่าจะอนุมัติ revision ล่าสุด</small>}
          <button className="daily-metrics__history-toggle" type="button" aria-expanded={historyDate === item.businessDate} onClick={() => void toggleHistory(item.businessDate)}>{historyDate === item.businessDate ? "ซ่อนประวัติ revision" : "ดูประวัติ revision"}</button>
          {historyDate === item.businessDate && <ol className="daily-metrics__history">{history.map((revision) => <li key={revision.revision}>
            <strong>Revision {revision.revision}</strong><span>{revision.approvalState === "approved" ? "อนุมัติแล้ว" : "รออนุมัติ"} · {revision.valueBasis} · {revision.entryMethod === "csv_import" ? "CSV" : "กรอกด้วยมือ"}</span>
            <span>รายได้ {formatBaht(revision.revenueSatang)} · ธุรกรรม {text(revision.transactions)} · ลูกค้า {text(revision.guests)}</span>
            <small>{revision.createdAt} · {revision.sourceReference}</small>
          </li>)}</ol>}
        </div>
        <div className="daily-metrics__record-actions"><button className="admin-secondary-button" type="button" onClick={() => selectRecord(item)}>แก้ไข revision ใหม่</button>
          {session.user.role === "owner" && item.approvalState === "pending" && <button className="admin-primary-button" type="button" disabled={busy} onClick={() => void approve(item)}>อนุมัติ revision {item.currentRevision}</button>}</div>
      </article>)}</div>}
    </section>
  </section>;
}

function parseForm(form: FormState): DailyMetricValues | null {
  const money = [form.revenue, form.foodRevenue, form.beverageRevenue, form.adCost, form.operatingExpense].map(bahtToSatang);
  const counts = [form.guests, form.transactions].map(parseCount);
  if (money.includes(undefined) || counts.includes(undefined)) return null;
  return {
    revenueSatang: money[0]!, guests: counts[0]!, transactions: counts[1]!,
    foodRevenueSatang: money[1]!, beverageRevenueSatang: money[2]!, adCostSatang: money[3]!,
    operatingExpenseSatang: money[4]!, valueBasis: form.valueBasis, sourceType: form.sourceType,
    sourceReference: form.sourceReference.trim(), verificationState: form.verificationState,
  };
}

function parseCount(value: string): number | null | undefined {
  if (!value.trim()) return null;
  if (!/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}
function blankForm(date: string): FormState { return { date, revenue: "", guests: "", transactions: "", foodRevenue: "", beverageRevenue: "", adCost: "", operatingExpense: "", sourceReference: "", valueBasis: "actual", sourceType: "pos", verificationState: "unverified" }; }
function allowed(session: AdminSession, capability: string) { return session.capabilities.includes("*") || session.capabilities.includes(capability); }
function message(reason: unknown) { return reason instanceof PublicApiError ? reason.status === 409 ? "ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่และตรวจทานก่อนลองอีกครั้ง" : reason.status === 403 ? "บัญชีนี้ไม่มีสิทธิ์ดำเนินการ" : reason.message : "ดำเนินการไม่สำเร็จ กรุณาลองใหม่"; }
function errorLabel(code: string) { return code === "duplicate_date" ? "วันที่ซ้ำกันในไฟล์" : code === "date_already_recorded" ? "วันที่นี้มีระเบียนแล้ว" : code === "duplicate_import" ? "ไฟล์นี้เคยนำเข้าแล้ว" : "รูปแบบแถวไม่ถูกต้อง"; }
function todayBangkok() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
function initialRange() { const to = todayBangkok(); const [year, month, day] = to.split("-").map(Number); return { from: new Date(Date.UTC(year!, month! - 1, day! - 30)).toISOString().slice(0, 10), to }; }
function text(value: number | null) { return value === null ? "ไม่ทราบ" : value.toLocaleString("th-TH"); }
function baht(value: number | null) { return value === null ? "" : `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`; }
function formatBaht(value: number | null) { return value === null ? "ไม่ทราบ" : `฿${(value / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
