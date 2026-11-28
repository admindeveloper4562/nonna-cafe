import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { AdminCampaignSchema, CampaignChannelSchema, CampaignDraftInputSchema, type AdminCampaign, type AdminSession, type CampaignDraftInput, type MarketingOverview } from "../../../packages/contracts/src";
import { createCampaign, getAdminCampaigns, getCampaignRevisions, getMarketingOverview, transitionCampaign } from "../../../src/client/campaigns-api";
import { bahtToSatang, bangkokInputToUtc, defaultBangkokInput } from "../../../src/marketing/campaign-fields";
import { VoucherManagement } from "./VoucherManagement";
import "./marketing.css";

const CampaignLinks = lazy(() => import("./CampaignLinks").then((module) => ({ default: module.CampaignLinks })));

const channelLabels = {
  facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", line: "LINE",
  "google-business-profile": "Google Business Profile", website: "เว็บไซต์", print: "สื่อสิ่งพิมพ์", event: "กิจกรรม",
} as const;

type FormState = Omit<CampaignDraftInput, "budgetSatang" | "startAt" | "endAt"> & { budgetBaht: string; startLocal: string; endLocal: string };

function emptyForm(): FormState {
  return {
    slug: "", objective: "", targetAudience: "", startLocal: defaultBangkokInput(1, 10), endLocal: defaultBangkokInput(8, 20),
    budgetBaht: "", offerRedemptionLimit: null, promotionPublicDisplay: false, isSynthetic: true,
    responsibleUserId: null, channels: ["facebook", "instagram"],
    translations: [
      { locale: "th-TH", title: "", description: "", offerTerms: null },
      { locale: "en", title: "", description: "", offerTerms: null },
    ],
  };
}

export function MarketingWorkspace({ session }: { session: AdminSession }) {
  const [view, setView] = useState<"overview" | "campaigns" | "links">("overview");
  const [campaigns, setCampaigns] = useState<AdminCampaign[]>([]);
  const [overview, setOverview] = useState<MarketingOverview | null>(null);
  const [period, setPeriod] = useState({ from: "", to: "" });
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Record<string, Array<{ revision: number; state: string; createdAt: string }>>>({});

  async function refresh() {
    const [items, summary] = await Promise.all([getAdminCampaigns(), getMarketingOverview(period.from || undefined, period.to || undefined)]);
    setCampaigns(items);
    setOverview(summary);
    setPeriod(summary.period);
  }

  useEffect(() => {
    let active = true;
    void Promise.all([getAdminCampaigns(), getMarketingOverview()]).then(([items, overview]) => {
      if (active) { setCampaigns(items); setOverview(overview); setPeriod(overview.period); }
    }).catch(() => { if (active) setError("โหลดข้อมูลการตลาดไม่ได้ กรุณาลองอีกครั้ง"); })
      .finally(() => { if (active) setOverviewLoading(false); });
    return () => { active = false; };
  }, []);

  async function applyOverviewPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOverviewLoading(true); setError("");
    try {
      const result = await getMarketingOverview(period.from, period.to);
      setOverview(result); setPeriod(result.period);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ช่วงเวลานี้ใช้ไม่ได้ กรุณาตรวจสอบวันที่");
    } finally { setOverviewLoading(false); }
  }

  function patchForm(patch: Partial<FormState>) { setForm((current) => ({ ...current, ...patch })); }
  function patchTranslation(index: number, field: "title" | "description" | "offerTerms", value: string) {
    setForm((current) => ({ ...current, translations: current.translations.map((item, i) => i === index ? { ...item, [field]: field === "offerTerms" ? value || null : value } : item) }));
  }

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const budgetSatang = bahtToSatang(form.budgetBaht);
    const startAt = bangkokInputToUtc(form.startLocal);
    const endAt = bangkokInputToUtc(form.endLocal);
    if (budgetSatang === undefined || !startAt || !endAt) {
      setError("ตรวจสอบจำนวนเงินและวันเวลาอีกครั้ง · วันที่ทั้งหมดอ้างอิงเวลาเอเชีย/กรุงเทพฯ"); setBusy(false); return;
    }
    const input = CampaignDraftInputSchema.safeParse({
      slug: form.slug, objective: form.objective, targetAudience: form.targetAudience,
      startAt, endAt, budgetSatang, responsibleUserId: form.responsibleUserId,
      offerRedemptionLimit: form.offerRedemptionLimit, promotionPublicDisplay: form.promotionPublicDisplay, isSynthetic: form.isSynthetic,
      channels: form.channels, translations: form.translations,
    });
    if (!input.success) { setError("กรอกชื่อภาษาไทย ภาษาอังกฤษ ช่วงเวลา และช่องทางให้ครบถ้วน"); setBusy(false); return; }
    try {
      const saved = await createCampaign(input.data, session);
      const campaign = AdminCampaignSchema.parse(saved.campaign);
      setMessage(`บันทึกแคมเปญฉบับร่างแล้ว · ${campaign.slug}`);
      setForm(emptyForm()); await refresh(); setView("campaigns");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกไม่ได้ กรุณาลองใหม่");
    } finally { setBusy(false); }
  }

  async function transition(campaign: AdminCampaign, action: "approve" | "activate" | "end") {
    setBusy(true); setError(""); setMessage("");
    try {
      await transitionCampaign(campaign.id, action, campaign.revision, session);
      setMessage(`ปรับสถานะแคมเปญแล้ว · ${campaign.slug}`); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "สถานะเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่"); }
    finally { setBusy(false); }
  }

  async function showHistory(campaign: AdminCampaign) {
    try {
      const result = await getCampaignRevisions(campaign.id);
      setHistory((current) => ({ ...current, [campaign.id]: result.revisions }));
    } catch { setError("เปิดประวัติฉบับแก้ไขไม่ได้"); }
  }

  const canApprove = session.capabilities.includes("*") || session.capabilities.includes("campaigns:approve");
  const canWrite = session.capabilities.includes("*") || session.capabilities.includes("campaigns:write");
  const canManageVouchers = session.capabilities.includes("*") || session.capabilities.includes("vouchers:write");
  const channels = CampaignChannelSchema.options;

  return (
    <section className="marketing-workspace" aria-labelledby="marketing-title">
      <header className="admin-page-heading">
        <p className="admin-kicker">NONNA · MARKETING STUDIO · LOCAL</p>
        <h1 id="marketing-title">พื้นที่วางแผนการตลาด</h1>
        <p>จัดเตรียมแคมเปญและเนื้อหาในข้อมูลทดสอบ ไม่มีการเผยแพร่ โฆษณา หรือให้ส่วนลดจริงจากหน้านี้</p>
      </header>
      <nav className="marketing-tabs" aria-label="ส่วนงานการตลาด">
        <button type="button" aria-pressed={view === "overview"} onClick={() => setView("overview")}>ภาพรวม</button>
        <button type="button" aria-pressed={view === "campaigns"} onClick={() => setView("campaigns")}>แคมเปญ</button>
        <button type="button" aria-pressed={view === "links"} onClick={() => setView("links")}>ลิงก์ติดตามและ QR</button>
      </nav>
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {message && <p className="admin-success" role="status">{message}</p>}
      {view === "overview" && (
        <div className="marketing-overview">
          <p className="marketing-synthetic-note">สรุปจากระเบียนที่บันทึกในเครื่อง แยกข้อมูลสังเคราะห์ออกจากข้อมูลที่ไม่ได้ติดป้ายสังเคราะห์ ซึ่งยังไม่ถือว่าเป็นข้อมูลจริงที่ตรวจสอบแล้ว</p>
          <form className="marketing-overview-period" onSubmit={(event) => void applyOverviewPeriod(event)}>
            <label>ตั้งแต่<input type="date" required value={period.from} onChange={(event) => setPeriod((value) => ({ ...value, from: event.target.value }))} /></label>
            <label>ถึง<input type="date" required value={period.to} onChange={(event) => setPeriod((value) => ({ ...value, to: event.target.value }))} /></label>
            <span>วันที่ธุรกิจ · Asia/Bangkok · สูงสุด 93 วัน</span>
            <button className="marketing-primary" type="submit" disabled={overviewLoading || !period.from || !period.to}>{overviewLoading ? "กำลังโหลด…" : "ใช้ช่วงวันที่"}</button>
          </form>
          {overviewLoading && <p className="marketing-empty" role="status">กำลังสรุประเบียนที่บันทึก…</p>}
          {overview && !overviewLoading && <>
            <div className="marketing-overview-grid">
              <article className="marketing-count-card"><span>แคมเปญในช่วงนี้</span><strong>{overview.campaigns.total}</strong><small>ฉบับร่าง {overview.campaigns.draft} · อนุมัติ {overview.campaigns.approved} · เริ่มแล้ว {overview.campaigns.active} · จบ {overview.campaigns.ended}</small><small>สังเคราะห์ {overview.campaigns.synthetic} · ไม่ติดป้ายสังเคราะห์ {overview.campaigns.nonSynthetic}</small></article>
              <article className="marketing-count-card"><span>เนื้อหาในปฏิทิน</span><strong>{overview.content.total}</strong><small>ฉบับร่าง {overview.content.draft} · รอตรวจ {overview.content.review} · อนุมัติ {overview.content.approved} · บันทึกว่าเผยแพร่ {overview.content.published}</small><small>สังเคราะห์ {overview.content.synthetic} · ไม่ติดป้ายสังเคราะห์ {overview.content.nonSynthetic}</small></article>
              <article className="marketing-count-card"><span>เปิดลิงก์ติดตาม</span><strong>{overview.engagement.campaignLinkOpens}</strong><small>สังเคราะห์ {overview.engagement.campaignLinkOpensSynthetic} · ไม่ติดป้ายสังเคราะห์ {overview.engagement.campaignLinkOpensNonSynthetic}</small></article>
              <article className="marketing-count-card"><span>เปิดลิงก์ QR</span><strong>{overview.engagement.qrCodeOpens}</strong><small>สังเคราะห์ {overview.engagement.qrCodeOpensSynthetic} · ไม่ติดป้ายสังเคราะห์ {overview.engagement.qrCodeOpensNonSynthetic} · ไม่ใช่จำนวนผู้เข้าร้าน</small></article>
              <article className="marketing-count-card"><span>การแลกใช้คูปอง</span><strong>{overview.redemptions.total}</strong><small>สังเคราะห์ {overview.redemptions.synthetic} · ไม่ติดป้ายสังเคราะห์ {overview.redemptions.nonSynthetic}</small></article>
              <article className="marketing-outcome-card"><span>รายได้ที่ระบุแคมเปญ</span><strong>ยังไม่มีข้อมูล</strong><small>ยังไม่มีวิธีระบุรายได้ต่อแคมเปญที่ผ่านการตรวจสอบ · ค่านี้ไม่ใช่ศูนย์</small></article>
            </div>
            <p className="marketing-measurement-note">การเปิดลิงก์ไม่ยืนยันผู้เข้าชมหรือผู้มาใช้บริการ การแลกคูปองไม่ยืนยันยอดขาย และข้อมูลที่ไม่ได้ติดป้ายสังเคราะห์ไม่ได้รับรองว่าเป็นข้อมูลจริง</p>
          </>}
          <button className="marketing-primary" type="button" onClick={() => setView("campaigns")}>เปิดแคมเปญ</button>
        </div>
      )}
      {view === "campaigns" && (
        <div className="marketing-campaign-layout">
          <section className="marketing-campaign-list" aria-labelledby="campaign-list-title">
            <div className="marketing-subheading"><div><p className="admin-kicker">CAMPAIGN PLANNER</p><h2 id="campaign-list-title">แคมเปญที่บันทึก</h2></div><span>{campaigns.length} รายการ</span></div>
            {campaigns.length === 0 ? <p className="marketing-empty">ยังไม่มีแคมเปญที่บันทึก · สร้างฉบับร่างทดสอบได้ทางแบบฟอร์ม</p> : campaigns.map((campaign) => (
              <article className="marketing-campaign-card" key={campaign.id}>
                <div className="marketing-campaign-card__top"><div><p className="admin-kicker">{campaign.slug}</p><h3>{campaign.translations.find((item) => item.locale === "th-TH")?.title}</h3><p>{campaign.translations.find((item) => item.locale === "en")?.title}</p></div><span className={`marketing-status marketing-status--${campaign.status}`}>{statusLabel[campaign.status]}</span></div>
                <p className="marketing-campaign-card__meta">{new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(campaign.startAt))} – {new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(campaign.endAt))} · revision {campaign.revision}</p>
                <p className="marketing-channel-list">{campaign.channels.map((channel) => channelLabels[channel]).join(" · ")}</p>
                {campaign.promotionPublicDisplay && <p className="marketing-channel-list">{campaign.isSynthetic ? "ข้อมูลสังเคราะห์ · แสดงได้เฉพาะเครื่องพัฒนา" : campaign.ownerPublicationApproved ? "ได้รับอนุมัติเพื่อเผยแพร่" : "รอเจ้าของร้านอนุมัติ · ซ่อนจากเว็บไซต์สาธารณะ"}</p>}
                <div className="marketing-actions">
                  {canApprove && campaign.status === "draft" && <button type="button" disabled={busy} onClick={() => void transition(campaign, "approve")}>อนุมัติแผน</button>}
                  {canApprove && campaign.status === "approved" && <button type="button" disabled={busy} onClick={() => void transition(campaign, "activate")}>เริ่มสถานะในเครื่อง</button>}
                  {canApprove && campaign.status === "active" && <button type="button" disabled={busy} onClick={() => void transition(campaign, "end")}>จบแคมเปญ</button>}
                  <button type="button" disabled={busy} onClick={() => void showHistory(campaign)}>ประวัติ</button>
                </div>
                {canManageVouchers && (campaign.status === "approved" || campaign.status === "active") && <VoucherManagement campaign={campaign} session={session} />}
                {history[campaign.id] && <ol className="marketing-history">{history[campaign.id].map((item) => <li key={item.revision}>Revision {item.revision} · {statusLabel[item.state as keyof typeof statusLabel]} · {new Date(item.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</li>)}</ol>}
              </article>
            ))}
          </section>
          <form className="marketing-form" onSubmit={(event) => void saveCampaign(event)}>
            <div className="marketing-subheading"><div><p className="admin-kicker">NEW LOCAL DRAFT</p><h2>สร้างแคมเปญฉบับร่าง</h2></div></div>
            <label>Slug ภาษาอังกฤษ<input required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(event) => patchForm({ slug: event.target.value })} /></label>
            <label>ชื่อแคมเปญภาษาไทย<input required maxLength={200} value={form.translations[0].title} onChange={(event) => patchTranslation(0, "title", event.target.value)} /></label>
            <label>ชื่อแคมเปญภาษาอังกฤษ<input required maxLength={200} value={form.translations[1].title} onChange={(event) => patchTranslation(1, "title", event.target.value)} /></label>
            <label>ข้อกำหนดโปรโมชันภาษาไทย<textarea maxLength={2000} value={form.translations[0].offerTerms ?? ""} onChange={(event) => patchTranslation(0, "offerTerms", event.target.value)} /></label>
            <label>ข้อกำหนดโปรโมชันภาษาอังกฤษ<textarea maxLength={2000} value={form.translations[1].offerTerms ?? ""} onChange={(event) => patchTranslation(1, "offerTerms", event.target.value)} /></label>
            <div className="marketing-form-grid">
              <label>เป้าหมาย<input required maxLength={500} value={form.objective} onChange={(event) => patchForm({ objective: event.target.value })} /></label>
              <label>กลุ่มเป้าหมาย (สมมติฐาน)<input maxLength={500} value={form.targetAudience} onChange={(event) => patchForm({ targetAudience: event.target.value })} /></label>
              <label>เริ่ม · เวลาเอเชีย/กรุงเทพฯ<input required type="datetime-local" value={form.startLocal} onChange={(event) => patchForm({ startLocal: event.target.value })} /></label>
              <label>สิ้นสุด · เวลาเอเชีย/กรุงเทพฯ<input required type="datetime-local" value={form.endLocal} onChange={(event) => patchForm({ endLocal: event.target.value })} /></label>
              <label>งบประมาณแผน (บาท · เว้นว่างได้)<input inputMode="decimal" placeholder="ไม่ทราบ" value={form.budgetBaht} onChange={(event) => patchForm({ budgetBaht: event.target.value })} /></label>
              <label>จำกัดการแลกใช้ทั้งหมด (เว้นว่างได้)<input type="number" min="1" max="1000000" value={form.offerRedemptionLimit ?? ""} onChange={(event) => patchForm({ offerRedemptionLimit: event.target.value ? Number(event.target.value) : null })} /></label>
            </div>
            <fieldset className="marketing-channel-fieldset"><legend>ช่องทางที่เสนอ</legend>{channels.map((channel) => <label key={channel}><input type="checkbox" checked={form.channels.includes(channel)} onChange={(event) => patchForm({ channels: event.target.checked ? [...form.channels, channel] : form.channels.filter((item) => item !== channel) })} />{channelLabels[channel]}</label>)}</fieldset>
            <fieldset className="marketing-channel-fieldset"><legend>ข้อเสนอ · เนื้อหาสังเคราะห์เท่านั้น</legend>
              <label><input type="checkbox" checked={form.isSynthetic} onChange={(event) => patchForm({ isSynthetic: event.target.checked })} />ทำเครื่องหมายข้อมูลนี้เป็นข้อมูลสังเคราะห์</label>
              <label><input type="checkbox" checked={form.promotionPublicDisplay} onChange={(event) => patchForm({ promotionPublicDisplay: event.target.checked })} />แสดงโปรโมชันในหน้าเว็บไซต์ท้องถิ่น</label>
            </fieldset>
            <p className="admin-form-warning">การบันทึกเป็นเพียงฉบับร่างสังเคราะห์ ไม่มีการจองงบ ไม่มีส่วนลดจริง และไม่มีการเผยแพร่ผ่านแพลตฟอร์มภายนอก</p>
            {canWrite ? <button className="marketing-primary" type="submit" disabled={busy}>{busy ? "กำลังบันทึก…" : "บันทึกฉบับร่าง"}</button> : <p className="admin-alert" role="alert">บัญชีนี้ไม่มีสิทธิ์สร้างแคมเปญ</p>}
          </form>
        </div>
      )}
      {view === "links" && <Suspense fallback={<p role="status">กำลังเปิดเครื่องมือลิงก์…</p>}><CampaignLinks session={session} /></Suspense>}
    </section>
  );
}

const statusLabel: Record<AdminCampaign["status"], string> = { draft: "ฉบับร่าง", approved: "อนุมัติแล้ว · ยังไม่เผยแพร่", active: "กำลังดำเนินการในเครื่อง", ended: "สิ้นสุด" };
