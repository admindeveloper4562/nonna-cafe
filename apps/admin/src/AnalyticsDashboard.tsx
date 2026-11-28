import { useEffect, useState } from "react";
import type { AdminSession, AnalyticsFunnelReport, CampaignAttributionReport } from "../../../packages/contracts/src";
import { getAnalyticsFunnel, getCampaignAttribution } from "../../../src/client/analytics-reports-api";
import { PublicApiError } from "../../../src/client/public-api";
import { DailyMetricsManagement } from "./DailyMetricsManagement";
import "./analytics-dashboard.css";

type Scope = "synthetic" | "actual";

export function AnalyticsDashboard({ session }: { session: AdminSession }) {
  const initial = initialPeriod();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [applied, setApplied] = useState(initial);
  const [scope, setScope] = useState<Scope>("synthetic");
  const [report, setReport] = useState<AnalyticsFunnelReport | null>(null);
  const [attribution, setAttribution] = useState<CampaignAttributionReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void Promise.all([getAnalyticsFunnel(applied.from, applied.to), getCampaignAttribution(applied.from, applied.to)]).then(([value, attributionValue]) => {
      if (active) { setReport(value); setAttribution(attributionValue); setError(""); }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof PublicApiError && reason.status === 403
        ? "บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลวิเคราะห์"
        : "โหลดข้อมูลช่วงวันที่นี้ไม่ได้ กรุณาตรวจสอบวันและลองอีกครั้ง");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applied]);

  const data = report?.[scope];
  const financial = report?.financials[scope];
  return (
    <section className="admin-view analytics-dashboard" aria-busy={loading}>
      <header className="admin-page-heading">
        <p className="admin-kicker">BUSINESS INTELLIGENCE · BI-002</p>
        <h1>เส้นทางจากเนื้อหาสู่การมาเยือน</h1>
        <p>สรุปยอดตามแหล่งข้อมูลและช่วงเวลา โดยไม่จับคู่ผู้เข้าชมกับคำขอจองที่ระบบยังเชื่อมโยงกันไม่ได้</p>
      </header>

      <form className="analytics-range" onSubmit={(event) => { event.preventDefault(); setLoading(true); setApplied({ from, to }); }}>
        <label>ตั้งแต่วันที่<input type="date" value={from} max={to} required onChange={(event) => setFrom(event.target.value)} /></label>
        <label>ถึงวันที่<input type="date" value={to} min={from} required onChange={(event) => setTo(event.target.value)} /></label>
        <button className="admin-primary-button" type="submit" disabled={loading}>แสดงข้อมูล</button>
        {report && <span className="analytics-period-note">เวลาเอเชีย/กรุงเทพฯ · ถึง {report.period.untilExclusiveUtc} UTC (ไม่รวม)</span>}
      </form>

      {error && <p className="admin-alert" role="alert">{error}</p>}
      {loading && <p className="admin-inline-loading" role="status">กำลังรวมข้อมูลจากฐานข้อมูลในเครื่อง…</p>}
      {!loading && report && data && (
        <>
          <div className="analytics-scope" aria-label="เลือกชุดข้อมูล">
            <button type="button" aria-pressed={scope === "synthetic"} onClick={() => setScope("synthetic")}>ข้อมูลสังเคราะห์</button>
            <button type="button" aria-pressed={scope === "actual"} onClick={() => setScope("actual")}>ข้อมูลที่ไม่ทำเครื่องหมายสังเคราะห์</button>
          </div>
          <p className="analytics-note" role="status">
            {data.hasRecords ? (scope === "synthetic" ? "กำลังแสดงระเบียนสังเคราะห์สำหรับการพัฒนา" : "กำลังแสดงระเบียนที่ตั้งค่า is_synthetic = 0; ยังต้องตรวจสอบแหล่งข้อมูลก่อนใช้เป็นผลจริง") :
              (scope === "synthetic" ? "ไม่มีระเบียนสังเคราะห์ในช่วงนี้" : "ไม่มีระเบียนที่ตั้งค่า is_synthetic = 0 ในช่วงนี้")}
            {" "}ยอดแต่ละส่วนเป็นข้อมูลรวมที่ไม่เชื่อมเป็นกลุ่มลูกค้าเดียวกัน
          </p>

          <section className="analytics-block" aria-labelledby="analytics-engagement-title">
            <div className="analytics-heading"><div><p className="admin-kicker">01 · CONTENT SIGNALS</p><h2 id="analytics-engagement-title">สัญญาณจากเว็บไซต์</h2></div><span>เวลารับเหตุการณ์: {report.period.from}–{report.period.to}</span></div>
            <div className="analytics-metrics">
              <Metric label="Page views" value={data.engagement.pageViews} note="แถวเหตุการณ์ ไม่ใช่จำนวนคนหรือ sessions · client-unverified" />
              <Metric label="เปิดหน้าเมนู" value={data.engagement.menuViews} note="เหตุการณ์ menu_view ในช่วงเดียวกัน" />
              <Metric label="แตะรายการเมนู" value={data.engagement.menuItemInteractions} note="การโต้ตอบที่เบราว์เซอร์ส่งมา" />
              <Metric label="โต้ตอบแกลเลอรี" value={data.engagement.galleryInteractions} note="การโต้ตอบที่เบราว์เซอร์ส่งมา" />
              <Metric label="เริ่มดูข้อมูลจอง" value={data.engagement.reservationStarts} note="สัญญาณความสนใจ ไม่ใช่คำขอจอง" />
              <Metric label="เปิด tracking link" value={data.engagement.campaignLinkOpens} note="คำขอ redirect; อาจรวม preview bot" />
              <Metric label="เปิด QR link" value={data.engagement.qrCodeOpens} note="คำขอ redirect; ไม่ยืนยันการมาเยือน" />
            </div>
          </section>

          <section className="analytics-block" aria-labelledby="analytics-reservation-title">
            <div className="analytics-heading"><div><p className="admin-kicker">02 · SAME REQUEST COHORT</p><h2 id="analytics-reservation-title">กลุ่มคำขอจอง</h2></div><span>สร้างคำขอในช่วงนี้ · สถานะนับถึงสิ้นวันสุดท้าย</span></div>
            <div className="analytics-metrics analytics-metrics--four">
              <Metric label="คำขอที่สร้าง" value={data.reservationCohort.requests} note="ตัวหารของ confirmation rate" />
              <Metric label="จำนวนแขกที่ร้องขอ" value={data.reservationCohort.requestedGuests} note="party_size รวมในกลุ่มคำขอเดียวกัน" />
              <Metric label="คำขอที่เคยยืนยัน" value={data.reservationCohort.confirmedRequests} note={`อัตรายืนยัน ${formatRate(data.reservationCohort.confirmationRate)} · ยืนยัน ÷ คำขอ`} />
              <Metric label="มาถึงแล้ว" value={data.reservationCohort.arrivedParties} note={`party_size ที่จองไว้ ${data.reservationCohort.arrivedPartySize.toLocaleString("th-TH")} · จำนวนแขกจริงยังไม่ได้บันทึก · ${formatRate(data.reservationCohort.arrivalRate)} ของคำขอที่ยืนยัน`} />
            </div>
          </section>

          <section className="analytics-block analytics-outcomes" aria-labelledby="analytics-outcomes-title">
            <div><p className="admin-kicker">03 · VERIFIED OPERATIONS</p><h2 id="analytics-outcomes-title">การใช้คูปองและข้อมูลการเงิน</h2></div>
            <Metric label="การแลกใช้คูปอง" value={data.redemptions} note="ระเบียนแลกใช้ที่บันทึกโดยพนักงานในช่วงนี้ · ยังไม่ผูกเป็นรายได้" />
            {financial?.status === "restricted" ? <div className="analytics-unavailable"><strong>ไม่มีสิทธิ์ดูข้อมูลการเงิน</strong><p>ข้อมูลรายได้และค่าใช้จ่ายสงวนไว้สำหรับบัญชีผู้จัดการและเจ้าของร้าน</p></div> : financial?.status === "unavailable" ?
              <div className="analytics-unavailable"><strong>ยังไม่มีข้อมูลการเงินที่อนุมัติ</strong><p>ข้อมูลที่ไม่มีต้องคงเป็นค่าว่าง ไม่ใช่ศูนย์</p></div> : financial && <div className="analytics-financials">
                <p className="analytics-note">{financial.status === "complete" ? "มีข้อมูลที่อนุมัติครบทุกวันในช่วงนี้" : `ยอดเป็นผลรวมเฉพาะวันที่มีข้อมูล: ${financial.recordDays}/${financial.periodDays} วัน · actual ต้องตรวจสอบและอนุมัติก่อน`}</p>
                <div className="analytics-metrics analytics-metrics--four">
                  <FinancialMetric label="รายได้รวม" value={financial.revenueSatang} note={`${financial.revenueDays}/${financial.periodDays} วันที่มีข้อมูล`} />
                  <FinancialCountMetric label="ธุรกรรม" value={financial.transactionCount} note={`${financial.transactionDays}/${financial.periodDays} วันที่มีข้อมูล`} />
                  <FinancialCountMetric label="ลูกค้า" value={financial.guestCount} note={`${financial.guestDays}/${financial.periodDays} วันที่มีข้อมูล`} />
                  <FinancialMetric label="ค่าใช้จ่ายการตลาด" value={financial.adCostSatang} note={`${financial.marketingCostDays}/${financial.periodDays} วันที่มีข้อมูล`} />
                </div>
              </div>}
          </section>

          {attribution && <section className="analytics-block" aria-labelledby="analytics-attribution-title">
            <div className="analytics-heading"><div><p className="admin-kicker">04 · EVIDENCE-BASED ATTRIBUTION</p><h2 id="analytics-attribution-title">หลักฐานที่เชื่อมกับแคมเปญ</h2></div><span>{attribution.period.from}–{attribution.period.to} · Asia/Bangkok</span></div>
            <p className="analytics-note">การเปิดลิงก์คือ server redirect ไม่ใช่คนหรือการมาเยือน · คำขอจองจะถูกจัดเข้ากับแคมเปญเมื่อส่ง active link parameter ที่ตรงกันมากับคำขอเดียวกัน ค่าใน URL ปลอมได้ จึงไม่ใช่หลักฐานว่าคลิกหรือมาเยือน และไม่มีการเชื่อมข้ามเซสชัน · การแลกคูปองเป็นจำนวนครั้ง ไม่ใช่ยอดขาย</p>
            <div className="analytics-attribution-summary">
              <Metric label="คำขอที่มี direct link" value={scope === "synthetic" ? attribution.syntheticReservationSources.trackedLinkRequests : attribution.actualReservationSources.trackedLinkRequests} note="ใช้ content ID ที่เซิร์ฟเวอร์ตรวจสอบแล้ว ณ เวลาส่งคำขอ" />
              <Metric label="แจ้งแหล่งที่มาเอง" value={scope === "synthetic" ? attribution.syntheticReservationSources.selfReportedOnlyRequests : attribution.actualReservationSources.selfReportedOnlyRequests} note="แยกจากเครดิตแคมเปญ ไม่ map ไปยังแคมเปญ" />
              <Metric label="ไม่ทราบแหล่งที่มา" value={scope === "synthetic" ? attribution.syntheticReservationSources.unattributedRequests : attribution.actualReservationSources.unattributedRequests} note="ไม่มี direct link และไม่มีคำตอบแหล่งที่มา" />
              <Metric label="แหล่งข้อมูลไม่ตรงกัน" value={scope === "synthetic" ? attribution.syntheticReservationSources.sourceConflicts : attribution.actualReservationSources.sourceConflicts} note="เก็บคำตอบทั้งสองด้าน; direct link ยังคงเป็นแหล่งเครดิตแคมเปญ" />
            </div>
            <div className="analytics-attribution-table-wrap" role="region" aria-label="ตารางหลักฐานแคมเปญ · เลื่อนแนวนอนได้" tabIndex={0}>
              <table className="analytics-attribution-table">
                <caption>{scope === "synthetic" ? "กิจกรรมแคมเปญสังเคราะห์" : "กิจกรรมแคมเปญที่ไม่ได้ทำเครื่องหมายสังเคราะห์"}</caption>
                <thead><tr><th scope="col">แคมเปญ</th><th scope="col">เปิดลิงก์</th><th scope="col">เปิด QR</th><th scope="col">คำขอ</th><th scope="col">ยืนยัน</th><th scope="col">มาถึง</th><th scope="col">แลกคูปอง</th><th scope="col">รายได้ที่ระบุได้</th></tr></thead>
                <tbody>{attribution.campaigns.map((campaign) => {
                  const evidence = campaign[scope];
                  if (!evidence.linkOpens && !evidence.qrOpens && !evidence.reservationRequests && !evidence.voucherRedemptions) return null;
                  return <tr key={campaign.campaignId}>
                    <th scope="row">{scope === "synthetic" ? "[สังเคราะห์] " : ""}{campaign.titleThai || campaign.titleEnglish || campaign.slug}<small>{campaign.slug}</small></th>
                    <td>{evidence.linkOpens.toLocaleString("th-TH")}</td><td>{evidence.qrOpens.toLocaleString("th-TH")}</td>
                    <td>{evidence.reservationRequests.toLocaleString("th-TH")}</td><td>{evidence.confirmedReservations.toLocaleString("th-TH")}</td>
                    <td>{evidence.arrivedReservations.toLocaleString("th-TH")}</td><td>{evidence.voucherRedemptions.toLocaleString("th-TH")}</td>
                    <td>ไม่ทราบ</td>
                  </tr>;
                })}</tbody>
              </table>
              {attribution.campaignsTruncated && <p className="analytics-note">แสดง 200 แคมเปญแรกในช่วงนี้ ให้จำกัดช่วงวันที่เพื่อดูข้อมูลส่วนที่เหลือ</p>}
              {attribution.campaigns.every((campaign) => !Object.values(campaign[scope]).some((value) => value > 0)) && <p className="analytics-unavailable">ไม่มีหลักฐานแคมเปญในช่วงวันที่นี้</p>}
            </div>
            <p className="analytics-attribution-limits">รายได้รวมแสดงแยกในข้อมูลรายวันและไม่ถูกจัดสรรให้แคมเปญ · รายได้แคมเปญยังไม่พร้อมเพราะไม่มีการเชื่อมธุรกรรมรายรายการที่ตรวจสอบแล้ว · รายได้ส่วนเพิ่มไม่ได้วัด และผลเชิงสาเหตุยังไม่ยืนยัน.</p>
          </section>}
        </>
      )}
      <DailyMetricsManagement session={session} />
    </section>
  );
}

function Metric({ label, value, note }: { label: string; value: number; note: string }) {
  return <article className="analytics-metric"><span>{label}</span><strong>{value.toLocaleString("th-TH")}</strong><small>{note}</small></article>;
}

function FinancialMetric({ label, value, note }: { label: string; value: number | null; note: string }) {
  return <article className="analytics-metric"><span>{label}</span><strong>{value === null ? "ไม่ทราบ" : new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" }).format(value / 100)}</strong><small>{note}</small></article>;
}

function FinancialCountMetric({ label, value, note }: { label: string; value: number | null; note: string }) {
  return <article className="analytics-metric"><span>{label}</span><strong>{value === null ? "ไม่ทราบ" : value.toLocaleString("th-TH")}</strong><small>{note}</small></article>;
}

function formatRate(value: number | null) {
  return value === null ? "คำนวณไม่ได้ · ตัวหารเป็นศูนย์" : new Intl.NumberFormat("th-TH", { style: "percent", maximumFractionDigits: 1 }).format(value);
}

function initialPeriod() {
  const to = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = to.split("-").map(Number);
  const from = new Date(Date.UTC(year!, month! - 1, day! - 6)).toISOString().slice(0, 10);
  return { from, to };
}
