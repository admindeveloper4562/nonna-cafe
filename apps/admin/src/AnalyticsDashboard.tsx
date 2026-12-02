import { useEffect, useId, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AdminSession, AnalyticsFunnelReport, AnalyticsTrendReport, CampaignAttributionReport } from "../../../packages/contracts/src";
import { getAnalyticsFunnel, getAnalyticsTrends, getCampaignAttribution } from "../../../src/client/analytics-reports-api";
import { bahtToSatang } from "../../../src/marketing/campaign-fields";
import { parsePercentBasisPoints, projectScenario, type ScenarioAssumptions, type ScenarioCase } from "../../../src/metrics/scenario-calculations";
import { PublicApiError } from "../../../src/client/public-api";
import { DailyMetricsManagement } from "./DailyMetricsManagement";
import { ReportsAndExports } from "./ReportsAndExports";
import "./analytics-dashboard.css";

type Scope = "synthetic" | "actual";
type TrendPoint = { date: string; [key: string]: string | number | null };
type TrendLine = { key: string; label: string; color: string };

export function AnalyticsDashboard({ session }: { session: AdminSession }) {
  const initial = initialPeriod();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [applied, setApplied] = useState(initial);
  const [scope, setScope] = useState<Scope>("synthetic");
  const [report, setReport] = useState<AnalyticsFunnelReport | null>(null);
  const [previousReport, setPreviousReport] = useState<AnalyticsFunnelReport | null>(null);
  const [trends, setTrends] = useState<AnalyticsTrendReport | null>(null);
  const [attribution, setAttribution] = useState<CampaignAttributionReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const previous = previousPeriod(applied);
    void Promise.all([
      getAnalyticsFunnel(applied.from, applied.to), getCampaignAttribution(applied.from, applied.to),
      getAnalyticsTrends(applied.from, applied.to), getAnalyticsFunnel(previous.from, previous.to),
    ]).then(([value, attributionValue, trendValue, previousValue]) => {
      if (active) { setReport(value); setAttribution(attributionValue); setTrends(trendValue); setPreviousReport(previousValue); setError(""); }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof PublicApiError && reason.status === 403
        ? "บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลวิเคราะห์"
        : "โหลดข้อมูลช่วงวันที่นี้ไม่ได้ กรุณาตรวจสอบวันและลองอีกครั้ง");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applied]);

  const data = report?.[scope];
  const previousData = previousReport?.[scope];
  const financial = report?.financials[scope];
  const previousFinancial = previousReport?.financials[scope];
  const trend = trends?.[scope];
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

          {previousData && <section className="analytics-block" aria-labelledby="analytics-comparison-title">
            <div className="analytics-heading"><div><p className="admin-kicker">PERIOD COMPARISON</p><h2 id="analytics-comparison-title">เทียบช่วงก่อนหน้าที่มีจำนวนวันเท่ากัน</h2></div><span>{previousReport?.period.from}–{previousReport?.period.to}</span></div>
            <div className="analytics-comparisons">
              <ComparisonMetric label="Page views" current={data.engagement.pageViews} previous={previousData.engagement.pageViews} format={formatCount} note="เหตุการณ์ที่บันทึก ไม่ใช่คนหรือ sessions" />
              <ComparisonMetric label="คำขอจอง" current={data.reservationCohort.requests} previous={previousData.reservationCohort.requests} format={formatCount} note="คำขอที่สร้างในแต่ละช่วง" />
              <ComparisonMetric label="อัตรายืนยัน" current={data.reservationCohort.confirmationRate} previous={previousData.reservationCohort.confirmationRate} format={formatRate} note="ยืนยัน ÷ คำขอในกลุ่มเดียวกัน" />
              <ComparisonMetric label="อัตรามาถึง" current={data.reservationCohort.arrivalRate} previous={previousData.reservationCohort.arrivalRate} format={formatRate} note="มาถึง ÷ คำขอที่ยืนยันในกลุ่มเดียวกัน" />
              {financial?.status !== "restricted" && previousFinancial?.status !== "restricted" && <>
                <ComparisonMetric label="เฉลี่ยต่อธุรกรรม" current={averageSatang(financial)} previous={averageSatang(previousFinancial)} format={formatSatangCurrency} note="รายได้ ÷ ธุรกรรม; coverage ของสองช่องต้องตรงกัน" />
                <ComparisonMetric label="เฉลี่ยต่อลูกค้า" current={averageSatangByGuest(financial)} previous={averageSatangByGuest(previousFinancial)} format={formatSatangCurrency} note="รายได้ ÷ จำนวนลูกค้า; coverage ของสองช่องต้องตรงกัน" />
              </>}
            </div>
            <p className="analytics-note">ตัวเลขไม่ใช่ cohort เดียวกันข้ามช่วง · ค่าเฉลี่ยที่ข้อมูลไม่ครบหรือมีตัวหารเป็นศูนย์จะแสดงว่าไม่ทราบ</p>
          </section>}

          {trend && <section className="analytics-block" aria-labelledby="analytics-trends-title">
            <div className="analytics-heading"><div><p className="admin-kicker">DAILY RECORDS · ASIA/BANGKOK</p><h2 id="analytics-trends-title">แนวโน้มรายวัน</h2></div><span>{trends?.period.from}–{trends?.period.to}</span></div>
            <div className="analytics-trend-grid">
              <TrendChart title="เหตุการณ์เว็บไซต์ที่บันทึก" note="Page views และ menu views เป็น client-unverified event counts ไม่ใช่ reach, คน หรือ sessions." data={trend.map((point) => ({ date: point.date, pageViews: point.pageViews, menuViews: point.menuViews }))} lines={[{ key: "pageViews", label: "Page views", color: "#263b2a" }, { key: "menuViews", label: "Menu views", color: "#9b5b38" }]} format={formatCount} />
              <TrendChart title="คำขอและสถานะจองรายวัน" note="คำขอนับวันที่ส่ง; ยืนยันและมาถึงนับวันที่เปลี่ยนสถานะ จึงไม่ใช่ cohort เดียวกัน." data={trend.map((point) => ({ date: point.date, reservationRequests: point.reservationRequests, confirmations: point.confirmations, arrivals: point.arrivals }))} lines={[{ key: "reservationRequests", label: "คำขอที่สร้าง", color: "#263b2a" }, { key: "confirmations", label: "ยืนยันในวันนั้น", color: "#82934e" }, { key: "arrivals", label: "มาถึงในวันนั้น", color: "#d8ac66" }]} format={formatCount} />
              <TrendChart title="ความเห็นที่ผ่านการตรวจ" note="เฉพาะ feedback ที่ moderation_state เป็น reviewed; ไม่รวมข้อความหรือข้อมูลผู้ส่ง." data={trend.map((point) => ({ date: point.date, averageFeedbackRating: point.averageFeedbackRating, reviewedFeedback: point.reviewedFeedback }))} lines={[{ key: "averageFeedbackRating", label: "คะแนนเฉลี่ย 1–5", color: "#9b5b38" }]} format={formatRating} />
              {trends?.financials.status === "available" && trends.financials[scope] && <TrendChart title="รายได้และค่าใช้จ่ายการตลาดรายวัน" note="เฉพาะ revision ที่อนุมัติ; actual ต้อง verified. ยอดรายได้ทั้งหมดไม่ได้จัดสรรให้ campaign." data={trends.financials[scope]!.map((point) => ({ date: point.date, revenue: point.revenueSatang === null ? null : point.revenueSatang / 100, marketingCost: point.marketingCostSatang === null ? null : point.marketingCostSatang / 100 }))} lines={[{ key: "revenue", label: "รายได้รวม (บาท)", color: "#263b2a" }, { key: "marketingCost", label: "ค่าใช้จ่ายการตลาด (บาท)", color: "#9b5b38" }]} format={formatBaht} />}
            </div>
            {trends?.financials.status === "restricted" && <p className="analytics-note">แนวโน้มการเงินสงวนไว้สำหรับผู้จัดการและเจ้าของร้าน</p>}
          </section>}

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
            {financial?.status !== "restricted" && <ScenarioPlanner />}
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
      {!loading && report && <ReportsAndExports key={`${applied.from}:${applied.to}`} from={applied.from} to={applied.to} session={session} />}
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

type ScenarioKey = "conservative" | "base" | "optimistic";
type ScenarioDraft = {
  customersPerDay: string; averageSpendBaht: string; operatingDays: string; marginPercent: string;
  cases: Record<ScenarioKey, { customerGrowthPercent: string; spendGrowthPercent: string; marketingCostBaht: string }>;
};
const scenarioNames: Array<[ScenarioKey, string]> = [["conservative", "ระมัดระวัง"], ["base", "ฐานสมมติ"], ["optimistic", "เติบโตสูง"]];

function ScenarioPlanner() {
  const [draft, setDraft] = useState<ScenarioDraft>({
    customersPerDay: "", averageSpendBaht: "", operatingDays: "", marginPercent: "",
    cases: {
      conservative: { customerGrowthPercent: "", spendGrowthPercent: "", marketingCostBaht: "" },
      base: { customerGrowthPercent: "", spendGrowthPercent: "", marketingCostBaht: "" },
      optimistic: { customerGrowthPercent: "", spendGrowthPercent: "", marketingCostBaht: "" },
    },
  });
  const [submitted, setSubmitted] = useState(false);
  const customers = boundedInteger(draft.customersPerDay, 0, 100_000);
  const spend = bahtToSatang(draft.averageSpendBaht);
  const days = boundedInteger(draft.operatingDays, 1, 366);
  const margin = parsePercentBasisPoints(draft.marginPercent, 0, 10_000);
  const assumptions: ScenarioAssumptions = {
    customersPerDay: customers ?? null, averageSpendSatang: spend ?? null, operatingDays: days ?? null,
    contributionMarginBps: margin ?? null,
  };
  const invalid = customers === undefined || spend === undefined || days === undefined || margin === undefined
    || scenarioNames.some(([key]) => parsePercentBasisPoints(draft.cases[key].customerGrowthPercent, -10_000, 100_000) === undefined
      || parsePercentBasisPoints(draft.cases[key].spendGrowthPercent, -10_000, 100_000) === undefined
      || bahtToSatang(draft.cases[key].marketingCostBaht) === undefined);
  const projections = scenarioNames.map(([key, label]) => {
    const current = draft.cases[key];
    const scenario: ScenarioCase = {
      customerGrowthBps: parsePercentBasisPoints(current.customerGrowthPercent, -10_000, 100_000) ?? null,
      spendGrowthBps: parsePercentBasisPoints(current.spendGrowthPercent, -10_000, 100_000) ?? null,
      marketingCostSatang: bahtToSatang(current.marketingCostBaht) ?? null,
    };
    return { key, label, projection: projectScenario(assumptions, scenario) };
  });

  function updateCase(key: ScenarioKey, field: keyof ScenarioDraft["cases"][ScenarioKey], value: string) {
    setDraft((previous) => ({ ...previous, cases: { ...previous.cases, [key]: { ...previous.cases[key], [field]: value } } }));
  }

  return <section className="analytics-scenario" aria-labelledby="analytics-scenario-title">
    <div className="analytics-heading"><div><p className="admin-kicker">ASSUMPTION-BASED · NOT ACTUAL</p><h3 id="analytics-scenario-title">จำลองผลลัพธ์ทางการเงิน</h3></div></div>
    <p className="analytics-note">กรอก baseline และสมมติฐานเอง; ไม่มีการดึงตัวเลขจริงมาแทนช่องว่าง และแบบจำลองนี้ยังไม่บันทึกลงฐานข้อมูล. ยอด contribution เป็นค่าประมาณก่อน fixed costs ไม่ใช่กำไรสุทธิ. เว้น margin หากยังไม่มีค่าที่เจ้าของอนุมัติ.</p>
    <form onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }}>
      <div className="analytics-scenario-base">
        <label>ลูกค้าเฉลี่ยต่อวัน<input inputMode="numeric" required value={draft.customersPerDay} onChange={(event) => setDraft({ ...draft, customersPerDay: event.target.value })} /></label>
        <label>ค่าใช้จ่ายเฉลี่ยต่อลูกค้า · บาท<input inputMode="decimal" required value={draft.averageSpendBaht} onChange={(event) => setDraft({ ...draft, averageSpendBaht: event.target.value })} /></label>
        <label>วันเปิดดำเนินการ<input inputMode="numeric" required value={draft.operatingDays} onChange={(event) => setDraft({ ...draft, operatingDays: event.target.value })} /></label>
        <label>Contribution margin · % · optional<input inputMode="decimal" value={draft.marginPercent} onChange={(event) => setDraft({ ...draft, marginPercent: event.target.value })} /></label>
      </div>
      <div className="analytics-scenario-cases">
        {scenarioNames.map(([key, label]) => <fieldset key={key}><legend>{label} · projection</legend>
          <label>ลูกค้าเติบโต · %<input inputMode="decimal" required value={draft.cases[key].customerGrowthPercent} onChange={(event) => updateCase(key, "customerGrowthPercent", event.target.value)} /></label>
          <label>ยอดเฉลี่ยเติบโต · %<input inputMode="decimal" required value={draft.cases[key].spendGrowthPercent} onChange={(event) => updateCase(key, "spendGrowthPercent", event.target.value)} /></label>
          <label>ค่าใช้จ่ายการตลาด · บาท<input inputMode="decimal" value={draft.cases[key].marketingCostBaht} onChange={(event) => updateCase(key, "marketingCostBaht", event.target.value)} /></label>
        </fieldset>)}
      </div>
      {submitted && invalid && <p className="admin-alert" role="alert">ตรวจสอบตัวเลขอีกครั้ง: รับ growth ได้ตั้งแต่ −100% ถึง 1,000%; เงินใช้ทศนิยมได้ไม่เกิน 2 ตำแหน่ง.</p>}
      <button className="admin-primary-button" type="submit">คำนวณ projections</button>
    </form>
    {submitted && !invalid && <div className="analytics-attribution-table-wrap analytics-scenario-results" role="region" aria-label="ผลคำนวณฉากทัศน์ · เลื่อนแนวนอนได้" tabIndex={0}>
      <table className="analytics-attribution-table"><caption>ทุกแถวเป็นค่าประมาณจากสมมติฐานที่กรอก ไม่ใช่ผลธุรกิจที่เกิดขึ้นจริง</caption>
        <thead><tr><th scope="col">กรณี</th><th scope="col">รายได้ฐาน</th><th scope="col">รายได้คาดการณ์</th><th scope="col">รายได้ส่วนต่าง</th><th scope="col">Contribution ประมาณ</th></tr></thead>
        <tbody>{projections.map(({ key, label, projection }) => <tr key={key}><th scope="row">{label}</th>
          <td>{formatSatangCurrency(projection.baselineRevenueSatang)}</td><td>{formatSatangCurrency(projection.projectedRevenueSatang)}</td>
          <td>{formatSatangCurrency(projection.incrementalRevenueSatang)}</td><td>{formatSatangCurrency(projection.estimatedContributionSatang)}</td></tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

function ComparisonMetric({ label, current, previous, format, note }: { label: string; current: number | null; previous: number | null;
  format: (value: number | null) => string; note: string }) {
  return <article className="analytics-metric"><span>{label}</span><strong>{format(current)}</strong><small>ช่วงก่อนหน้า: {format(previous)}<br />{note}</small></article>;
}

function TrendChart({ title, note, data, lines, format }: { title: string; note: string; data: TrendPoint[]; lines: TrendLine[];
  format: (value: number | null) => string }) {
  const id = useId();
  const hasData = data.some((point) => lines.some((line) => typeof point[line.key] === "number"));
  return <section className="analytics-trend" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`}>{title}</h3>
    <p>{note}</p>
    <figure aria-labelledby={`${id}-title`}>
      {hasData ? <div className="analytics-chart">
        <ResponsiveContainer width="100%" height={250}>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
            <CartesianGrid stroke="rgb(38 59 42 / 12%)" strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={(date: string) => date.slice(5)} minTickGap={24} />
            <YAxis tickFormatter={(value: number) => format(value)} width={64} />
            <Tooltip labelFormatter={(date) => `วันที่ ${String(date)}`} />
            {lines.map((line) => <Line key={line.key} type="monotone" dataKey={line.key} name={line.label} stroke={line.color} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div> : <div className="analytics-unavailable">ยังไม่มีค่าที่สังเกตได้ในชุดข้อมูลนี้ · ค่าว่างไม่เท่ากับศูนย์</div>}
    </figure>
    <details className="analytics-trend-table">
      <summary>ดูข้อมูลรายวันเป็นตาราง</summary>
      <div className="analytics-attribution-table-wrap" role="region" aria-label={`ตาราง ${title} · เลื่อนแนวนอนได้`} tabIndex={0}>
        <table className="analytics-attribution-table"><caption>{title} · {note}</caption>
          <thead><tr><th scope="col">วันที่ · ICT</th>{lines.map((line) => <th scope="col" key={line.key}>{line.label}</th>)}</tr></thead>
          <tbody>{data.map((point) => <tr key={point.date}><th scope="row">{point.date}</th>{lines.map((line) => {
            const value = point[line.key];
            return <td key={line.key}>{format(typeof value === "number" ? value : null)}</td>;
          })}</tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>;
}

function averageSatang(financial: AnalyticsFunnelReport["financials"]["actual"] | undefined) {
  return financial && financial.status !== "restricted" && financial.revenueSatang !== null && financial.transactionCount !== null
    && financial.transactionCount > 0 && financial.revenueDays > 0 && financial.revenueDays === financial.transactionDays
    ? financial.revenueSatang / financial.transactionCount : null;
}

function averageSatangByGuest(financial: AnalyticsFunnelReport["financials"]["actual"] | undefined) {
  return financial && financial.status !== "restricted" && financial.revenueSatang !== null && financial.guestCount !== null
    && financial.guestCount > 0 && financial.revenueDays > 0 && financial.revenueDays === financial.guestDays
    ? financial.revenueSatang / financial.guestCount : null;
}

function previousPeriod({ from, to }: { from: string; to: string }) {
  const day = 86400000;
  const end = Date.parse(`${to}T00:00:00.000Z`);
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const previousTo = start - day;
  return {
    from: new Date(previousTo - (end - start)).toISOString().slice(0, 10),
    to: new Date(previousTo).toISOString().slice(0, 10),
  };
}

function formatCount(value: number | null) { return value === null ? "ไม่ทราบ" : value.toLocaleString("th-TH"); }
function formatRating(value: number | null) { return value === null ? "ไม่ทราบ" : `${value.toFixed(1)} / 5`; }
function boundedInteger(value: string, min: number, max: number): number | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  if (!/^\d{1,6}$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}
function formatBaht(value: number | null) {
  return value === null ? "ไม่ทราบ" : new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(value);
}
function formatSatangCurrency(value: number | null) { return value === null ? "ไม่ทราบ" : formatBaht(value / 100); }

function formatRate(value: number | null) {
  return value === null ? "คำนวณไม่ได้ · ตัวหารเป็นศูนย์" : new Intl.NumberFormat("th-TH", { style: "percent", maximumFractionDigits: 1 }).format(value);
}

function initialPeriod() {
  const to = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = to.split("-").map(Number);
  const from = new Date(Date.UTC(year!, month! - 1, day! - 6)).toISOString().slice(0, 10);
  return { from, to };
}
