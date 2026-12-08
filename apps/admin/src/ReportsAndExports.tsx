import { useState } from "react";
import type { AdminReport } from "../../../packages/contracts/src";
import { adminReportUrl, getAdminReport, getPreparedWeeklySettlementReport } from "../../../src/client/admin-reports-api";
import { PublicApiError } from "../../../src/client/public-api";

type ReportType = AdminReport["type"];
type Basis = AdminReport["basis"];
const reportLabels: Array<[ReportType, string]> = [
  ["daily", "ภาพรวมรายวัน"], ["weekly", "ภาพรวมรายสัปดาห์"], ["monthly", "ภาพรวมรายเดือน"],
  ["quarterly", "ภาพรวมรายไตรมาส"], ["yearly", "ภาพรวมรายปี"],
  ["campaign", "หลักฐานแคมเปญ"], ["reservation", "คำขอจอง"], ["feedback", "ความเห็นที่ผ่านการตรวจ"],
  ["financial", "ข้อมูลการเงิน"], ["settlement", "ยอดชำระจริงรายสัปดาห์"], ["completeness", "ความครบถ้วนของข้อมูล"],
];

export function ReportsAndExports({ from, to, session }: { from: string; to: string; session: { capabilities: string[] } }) {
  const [type, setType] = useState<ReportType>("daily");
  const [basis, setBasis] = useState<Basis>("synthetic");
  const [comparePrevious, setComparePrevious] = useState(false);
  const [reportFrom, setReportFrom] = useState(from);
  const [reportTo, setReportTo] = useState(to);
  const [report, setReport] = useState<AdminReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const canReadFinancials = session.capabilities.includes("metrics:read");
  const canAggregateFeedback = session.capabilities.includes("feedback:aggregate");

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError("");
    const first = Date.parse(`${reportFrom}T00:00:00.000Z`);
    const last = Date.parse(`${reportTo}T00:00:00.000Z`);
    const maxDays = ["quarterly", "yearly"].includes(type) ? 3660 : ["weekly", "monthly", "settlement"].includes(type) ? 366 : 93;
    if (!Number.isFinite(first) || !Number.isFinite(last) || last < first || last - first > (maxDays - 1) * 86400000) {
      setReport(null); setError(`กรุณาเลือกช่วงรายงานไม่เกิน ${maxDays} วัน`); setLoading(false); return;
    }
    try { setReport(await getAdminReport({ from: reportFrom, to: reportTo, type, basis,
      comparison: comparePrevious ? "previous_period" : "none", format: "json" })); }
    catch (reason) { setReport(null); setError(reason instanceof PublicApiError && reason.status === 403 ? "บัญชีนี้ไม่มีสิทธิ์สร้างรายงานประเภทนี้" : "สร้างรายงานไม่สำเร็จ กรุณาลองใหม่"); }
    finally { setLoading(false); }
  }

  async function loadPreparedWeekly() {
    setLoading(true); setError("");
    try { setReport((await getPreparedWeeklySettlementReport()).report); }
    catch (reason) {
      setReport(null);
      setError(reason instanceof PublicApiError && reason.status === 404
        ? "ยังไม่มีรายงานชำระเงินรายสัปดาห์ที่เตรียมไว้"
        : "โหลดรายงานที่เตรียมไว้ไม่สำเร็จ กรุณาลองใหม่");
    } finally { setLoading(false); }
  }

  const csvUrl = report ? adminReportUrl({ from: report.period.from, to: report.period.to,
    type: report.type, basis: report.basis, comparison: report.comparison ? "previous_period" : "none", format: "csv" }) : "";
  const supportsComparison = ["weekly", "monthly", "quarterly", "yearly"].includes(type);
  return <section className="analytics-block analytics-reports" aria-labelledby="analytics-reports-title">
    <div className="analytics-heading"><div><p className="admin-kicker">BI-007 · BOUNDED REPORTS</p><h2 id="analytics-reports-title">รายงานและส่งออก</h2></div><span>ช่วงรายงาน ICT {reportFrom}–{reportTo}</span></div>
    <p className="analytics-note">รายงานใช้เฉพาะข้อมูลที่จัดเก็บในช่วงวันที่ที่เลือก; รายละเอียดทั่วไปจำกัด 93 วัน รายสัปดาห์/รายเดือน/ยอดชำระจำกัด 366 วัน และรายไตรมาส/รายปีจำกัด 10 ปี. CSV ไม่รวมข้อมูลติดต่อหรือข้อความ feedback.</p>
    <form className="analytics-report-controls" onSubmit={(event) => void generate(event)}>
      <label>ตั้งแต่วันที่<input type="date" value={reportFrom} max={reportTo} required onChange={(event) => setReportFrom(event.target.value)} /></label>
      <label>ถึงวันที่<input type="date" value={reportTo} min={reportFrom} required onChange={(event) => setReportTo(event.target.value)} /></label>
      <label>ประเภทรายงาน<select value={type} onChange={(event) => {
        const next = event.target.value as ReportType;
        setType(next);
        if (!["weekly", "monthly", "quarterly", "yearly"].includes(next)) setComparePrevious(false);
      }}>
        {reportLabels.map(([value, label]) => <option key={value} value={value}
          disabled={(["financial", "settlement"].includes(value) && !canReadFinancials) || (value === "feedback" && !canAggregateFeedback)}>{label}</option>)}
      </select></label>
      {supportsComparison && <label className="analytics-report-comparison"><input type="checkbox" checked={comparePrevious}
        onChange={(event) => setComparePrevious(event.currentTarget.checked)} />เปรียบเทียบช่วงก่อนหน้าที่มีจำนวนวันเท่ากัน</label>}
      <label>ชุดข้อมูล<select value={basis} onChange={(event) => setBasis(event.target.value as Basis)}>
        <option value="synthetic">สังเคราะห์</option><option value="actual">ไม่ทำเครื่องหมายสังเคราะห์</option><option value="both">แยกทั้งสองชุด</option>
      </select></label>
      <button className="admin-primary-button" type="submit" disabled={loading}>{loading ? "กำลังสร้าง…" : "สร้างรายงาน"}</button>
    </form>
    {canReadFinancials && <button className="admin-secondary-button" type="button" onClick={() => void loadPreparedWeekly()} disabled={loading}>
      {loading ? "กำลังโหลด…" : "ดูรายงานชำระเงินสัปดาห์ล่าสุดที่เตรียมไว้"}
    </button>}
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {report && <div className="analytics-report-output" aria-live="polite">
      <div className="analytics-report-meta"><p>{reportLabels.find(([value]) => value === report.type)?.[1]} · {report.period.from}–{report.period.to} · {report.period.timeZone} · {report.basis}</p>
        <p>รายงานรุ่น {report.reportVersion} · สร้างเมื่อ {report.generatedAt}</p></div>
      <ul className="analytics-report-definitions">{report.definitions.map((definition) => <li key={definition}>{definition}</li>)}</ul>
      {report.truncated && <p className="analytics-note">รายการถูกจำกัดจำนวนเพื่อให้อยู่ในขอบเขตการส่งออก</p>}
      <div className="analytics-report-actions">
        <a className="admin-secondary-button" href={csvUrl}>ดาวน์โหลด CSV</a>
        <button className="admin-secondary-button" type="button" onClick={() => window.print()}>พิมพ์หรือบันทึก PDF</button>
      </div>
      <ReportTable report={report} />
      {report.comparison && <>
        <h3>ช่วงก่อนหน้า · {report.comparison.from}–{report.comparison.to}</h3>
        <ReportTable report={report} rows={report.comparison.rows} caption="ข้อมูลของช่วงก่อนหน้าที่มีจำนวนวันเท่ากัน" />
      </>}
    </div>}
  </section>;
}

function ReportTable({ report, rows = report.rows, caption }: { report: AdminReport; rows?: AdminReport["rows"]; caption?: string }) {
  const columns: Array<[keyof AdminReport["rows"][number], string, (value: unknown) => string]> = report.type === "campaign"
    ? [["campaignSlug", "แคมเปญ", valueText], ["basis", "ชุดข้อมูล", valueText], ["linkOpens", "เปิดลิงก์", valueText], ["qrOpens", "เปิด QR", valueText], ["reservationRequests", "คำขอ", valueText], ["confirmedRequests", "ยืนยัน", valueText], ["arrivedReservations", "มาถึง", valueText], ["redemptions", "แลกคูปอง", valueText], ["attributedRevenueSatang", "รายได้ที่ระบุได้ · satang", valueText]]
    : report.type === "settlement" ? report.basis === "actual"
      ? [["period", "สัปดาห์ ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["recordDays", "วันที่มี actual service day", valueText], ["financialStatus", "สถานะข้อมูลการเงิน", valueText], ["settledRevenueSatang", "ยอดที่ชำระแล้ว · satang", valueText], ["cashReceivedSatang", "เงินสดที่รับ · satang", valueText], ["cashChangeSatang", "เงินทอน · satang", valueText], ["cashSettledSatang", "เงินสดจัดสรรสุทธิ · satang", valueText], ["bankTransferSettledSatang", "โอนเงินที่ยืนยัน · satang", valueText], ["tipSatang", "ทิป · satang", valueText], ["refundSatang", "คืนเงิน · satang", valueText], ["refundedTipSatang", "คืนทิป · satang", valueText], ["discountSatang", "ส่วนลด · satang", valueText], ["depositSettledSatang", "มัดจำงานเลี้ยงที่จัดสรรแล้ว · satang (รวมอยู่ในยอดที่ชำระแล้ว)", valueText], ["depositHeldSatang", "มัดจำที่พักไว้เพื่อเจ้าของพิจารณา · satang", valueText], ["verifiedPayments", "รายการชำระที่ยืนยัน", valueText], ["cancelledOrders", "ยกเลิก", valueText], ["replacedOrders", "แก้ไขรายการ", valueText], ["recoveredPayments", "อ้างอิงกระดาษที่กู้คืน", valueText]]
      : [["period", "สัปดาห์ ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["settledRevenueSatang", "ยอดที่ชำระแล้ว · satang", valueText], ["cashReceivedSatang", "เงินสดที่รับ · satang", valueText], ["cashChangeSatang", "เงินทอน · satang", valueText], ["cashSettledSatang", "เงินสดจัดสรรสุทธิ · satang", valueText], ["bankTransferSettledSatang", "โอนเงินที่ยืนยัน · satang", valueText], ["tipSatang", "ทิป · satang", valueText], ["refundSatang", "คืนเงิน · satang", valueText], ["refundedTipSatang", "คืนทิป · satang", valueText], ["discountSatang", "ส่วนลด · satang", valueText], ["depositSettledSatang", "มัดจำงานเลี้ยงที่จัดสรรแล้ว · satang (รวมอยู่ในยอดที่ชำระแล้ว)", valueText], ["depositHeldSatang", "มัดจำที่พักไว้เพื่อเจ้าของพิจารณา · satang", valueText], ["verifiedPayments", "รายการชำระที่ยืนยัน", valueText], ["cancelledOrders", "ยกเลิก", valueText], ["replacedOrders", "แก้ไขรายการ", valueText], ["recoveredPayments", "อ้างอิงกระดาษที่กู้คืน", valueText]]
    : report.type === "financial" ? [["period", "ช่วง ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["revenueSatang", "รายได้ · satang", valueText], ["transactions", "ธุรกรรม", valueText], ["guests", "ลูกค้า", valueText], ["marketingCostSatang", "ค่าใช้จ่ายการตลาด · satang", valueText], ["financialStatus", "ความครบถ้วน", valueText], ["sourceTypes", "ที่มาชนิด", valueText], ["verificationStates", "การตรวจสอบ", valueText], ["revisionCount", "revisions", valueText]]
      : report.type === "reservation" ? [["period", "ช่วง ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["reservationRequests", "คำขอ", valueText], ["confirmedRequests", "ยืนยัน", valueText], ["arrivedReservations", "มาถึง", valueText], ["requestedPartySize", "party size ที่ขอ", valueText], ["arrivedPartySizeBooked", "party size ที่จองในคำขอมาถึง", valueText]]
        : report.type === "feedback" ? [["period", "ช่วง ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["reviewedFeedback", "ความเห็นที่ผ่านการตรวจ", valueText], ["averageFeedbackRating", "คะแนนเฉลี่ย 1–5", valueRating]]
          : report.type === "completeness" ? [["period", "ช่วง ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["eventRecords", "event records", valueText], ["pageViews", "page views", valueText], ["expectedDays", "วันที่คาดหวัง", valueText], ["recordDays", "วันที่มีระเบียน", valueText], ["revenueDays", "วันที่มีรายได้", valueText], ["financialStatus", "สถานะการเงิน", valueText]]
            : [["period", "ช่วง ICT", valueText], ["basis", "ชุดข้อมูล", valueText], ["pageViews", "page views", valueText], ["menuViews", "menu views", valueText], ["reservationRequests", "คำขอ", valueText], ["confirmedRequests", "ยืนยัน", valueText], ["arrivedReservations", "มาถึง", valueText], ["redemptions", "แลกคูปอง", valueText], ["reviewedFeedback", "feedback ที่ตรวจแล้ว", valueText], ["revenueSatang", "รายได้ · satang", valueText], ["marketingCostSatang", "ค่าใช้จ่ายการตลาด · satang", valueText], ["expectedDays", "วันที่คาดหวัง", valueText], ["revenueDays", "วันที่มีรายได้", valueText], ["marketingCostDays", "วันที่มีค่าใช้จ่าย", valueText], ["financialStatus", "ความครบถ้วน", valueText], ["verificationStates", "การตรวจสอบ", valueText]];
  return <div className="analytics-attribution-table-wrap analytics-report-table" role="region" aria-label="ตารางรายงาน · เลื่อนแนวนอนได้" tabIndex={0}>
    <table className="analytics-attribution-table"><caption>{caption ?? report.type} · {rows.length} แถว · null หมายถึงไม่มีค่าที่รายงานได้</caption>
      <thead><tr>{columns.map(([field, label]) => <th scope="col" key={field}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={`${row.period}-${row.basis}-${index}`}>
        {columns.map(([field, , format]) => <td key={field}>{format(row[field])}</td>)}
      </tr>)}</tbody>
    </table>
    {!rows.length && <p className="analytics-unavailable">ไม่มีระเบียนในรายงานช่วงนี้</p>}
  </div>;
}

function valueText(value: unknown) {
  if (value === null || value === undefined) return "ไม่ทราบ";
  return Array.isArray(value) ? value.join(", ") || "ไม่ระบุ" : String(value);
}
function valueRating(value: unknown) { return value === null || value === undefined ? "ไม่ทราบ" : `${Number(value).toFixed(2)} / 5`; }
