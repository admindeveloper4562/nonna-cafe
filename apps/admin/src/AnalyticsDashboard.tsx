import { useEffect, useState } from "react";
import type { AnalyticsFunnelReport } from "../../../packages/contracts/src";
import { getAnalyticsFunnel } from "../../../src/client/analytics-reports-api";
import { PublicApiError } from "../../../src/client/public-api";
import "./analytics-dashboard.css";

type Scope = "synthetic" | "actual";

export function AnalyticsDashboard() {
  const initial = initialPeriod();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [applied, setApplied] = useState(initial);
  const [scope, setScope] = useState<Scope>("synthetic");
  const [report, setReport] = useState<AnalyticsFunnelReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void getAnalyticsFunnel(applied.from, applied.to).then((value) => {
      if (active) { setReport(value); setError(""); }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof PublicApiError && reason.status === 403
        ? "บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลวิเคราะห์"
        : "โหลดข้อมูลช่วงวันที่นี้ไม่ได้ กรุณาตรวจสอบวันและลองอีกครั้ง");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applied]);

  const data = report?.[scope];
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
            <div className="analytics-unavailable"><strong>ธุรกรรมและรายได้ยังไม่มีข้อมูล</strong><p>ยังไม่มีระเบียนการเงินรายวันที่อนุมัติให้ใช้คำนวณ (BI-003) จึงแสดงเป็นข้อมูลที่ยังไม่มี ไม่ใช่ศูนย์</p></div>
          </section>
        </>
      )}
    </section>
  );
}

function Metric({ label, value, note }: { label: string; value: number; note: string }) {
  return <article className="analytics-metric"><span>{label}</span><strong>{value.toLocaleString("th-TH")}</strong><small>{note}</small></article>;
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
