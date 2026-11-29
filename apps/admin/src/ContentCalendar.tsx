import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CalendarContentTypeSchema,
  CalendarDraftInputSchema,
  CampaignChannelSchema,
  type AdminSession,
  type CalendarDraftInput,
  type CalendarItem,
} from "../../../packages/contracts/src";
import {
  createCalendarItem,
  editCalendarItem,
  getCalendarItems,
  getCalendarOptions,
  getCalendarRevisions,
  rescheduleCalendarItem,
  transitionCalendarItem,
} from "../../../src/client/marketing-calendar-api";
import { bangkokInputToUtc, defaultBangkokInput, utcToBangkokInput } from "../../../src/marketing/campaign-fields";
import "./calendar.css";

type Options = Awaited<ReturnType<typeof getCalendarOptions>>;
type View = "month" | "week" | "list";
type DraftForm = Omit<CalendarDraftInput, "hashtags"> & { hashtagsText: string; localTime: string };
type PreviewFormat = "facebook" | "square" | "portrait" | "vertical";
const channelNames: Record<(typeof CampaignChannelSchema.options)[number], string> = {
  facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", line: "LINE",
  "google-business-profile": "Google Business Profile", website: "เว็บไซต์", print: "สิ่งพิมพ์", event: "กิจกรรม",
};
const typeNames: Record<(typeof CalendarContentTypeSchema.options)[number], string> = {
  "facebook-post": "Facebook post", "instagram-post": "Instagram post", reel: "Reel", story: "Story",
  "line-announcement": "LINE announcement", "website-article": "บทความเว็บไซต์", "website-promotion": "โปรโมชันเว็บไซต์",
};
const statusNames: Record<CalendarItem["status"], string> = { draft: "ฉบับร่าง", review: "รอตรวจ", approved: "อนุมัติแล้ว", published: "บันทึกว่าเผยแพร่แล้ว" };

function bangkokToday() { return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10); }
function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10);
}
function addMonths(date: string, months: number) {
  const value = new Date(`${date.slice(0, 7)}-01T00:00:00Z`); value.setUTCMonth(value.getUTCMonth() + months); return value.toISOString().slice(0, 10);
}
function bangkokDate(utc: string) { return new Date(Date.parse(utc) + 7 * 60 * 60 * 1000).toISOString().slice(0, 10); }
function midnightUtc(date: string) { return new Date(`${date}T00:00:00+07:00`).toISOString(); }
function dayLabel(date: string) { return new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)); }
function timeLabel(utc: string) { return new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(utc)); }

function getWindow(cursor: string, view: View) {
  if (view === "week") {
    const day = new Date(`${cursor}T00:00:00Z`).getUTCDay();
    const start = addDays(cursor, -(day + 6) % 7);
    return { start, end: addDays(start, 7) };
  }
  const month = `${cursor.slice(0, 7)}-01`;
  if (view === "list") return { start: month, end: addMonths(month, 1) };
  const day = new Date(`${month}T00:00:00Z`).getUTCDay();
  const start = addDays(month, -(day + 6) % 7);
  return { start, end: addDays(start, 42) };
}

function emptyDraft(): DraftForm {
  return {
    campaignId: null, channel: "facebook", contentType: "facebook-post", scheduledAt: "", localTime: defaultBangkokInput(1, 11),
    assignedUserId: null, mediaAssetId: null, titleTh: "", titleEn: null, captionTh: "", captionEn: "", reviewNotes: "",
    hookTh: "", hookEn: "", ctaTh: "", ctaEn: "", hashtagsText: "", series: null,
  };
}

export function ContentCalendar({ session, mode = "calendar" }: { session: AdminSession; mode?: "calendar" | "studio" }) {
  const [view, setView] = useState<View>(mode === "studio" ? "list" : "month");
  const [cursor, setCursor] = useState(bangkokToday);
  const [filters, setFilters] = useState({ channel: "", campaignId: "", status: "" });
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [options, setOptions] = useState<Options | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<DraftForm>(emptyDraft);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [previewFormat, setPreviewFormat] = useState<PreviewFormat>("facebook");
  const [failedPreviewUrl, setFailedPreviewUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Array<{ revision: number; state: string; createdAt: string }>>([]);
  const dateWindow = useMemo(() => getWindow(cursor, view), [cursor, view]);
  const selected = items.find((item) => item.id === selectedId);
  const previewFailed = Boolean(selected?.mediaPreviewUrl && failedPreviewUrl === selected.mediaPreviewUrl);
  const canWrite = session.capabilities.includes("*") || session.capabilities.includes("campaigns:write");
  const canApprove = session.capabilities.includes("*") || session.capabilities.includes("campaigns:approve");

  async function refresh() {
    const result = await getCalendarItems(midnightUtc(dateWindow.start), midnightUtc(dateWindow.end), filters);
    setItems(result.items);
  }
  useEffect(() => {
    let active = true;
    const bounds = getWindow(cursor, view);
    Promise.all([
      getCalendarOptions(), getCalendarItems(midnightUtc(bounds.start), midnightUtc(bounds.end), filters),
    ]).then(([calendarOptions, result]) => {
      if (!active) return;
      setOptions(calendarOptions); setItems(result.items);
      setSelectedId((current) => result.items.some((item) => item.id === current) ? current : "");
      setError("");
    }).catch(() => { if (active) setError("โหลดปฏิทินไม่ได้ · ลองโหลดใหม่อีกครั้ง"); });
    return () => { active = false; };
  }, [cursor, view, filters]);

  function move(direction: number) {
    setCursor((current) => view === "month" ? addMonths(current, direction) : addDays(current, direction * (view === "week" ? 7 : 31)));
  }
  function patchDraft(field: string, value: string | null) { setDraft((current) => ({ ...current, [field]: value })); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const scheduledAt = bangkokInputToUtc(draft.localTime);
    if (!scheduledAt) { setError("ตรวจสอบวันและเวลา · ใช้เวลาเอเชีย/กรุงเทพฯ"); setBusy(false); return; }
    const input: Record<string, unknown> = { ...draft, scheduledAt, hashtags: draft.hashtagsText.split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean) };
    delete input.localTime; delete input.hashtagsText;
    const parsed = CalendarDraftInputSchema.safeParse(input);
    if (!parsed.success) { setError("กรอกหัวข้อภาษาไทยและตรวจสอบรายละเอียดอีกครั้ง"); setBusy(false); return; }
    try {
      const existing = editingId ? items.find((item) => item.id === editingId) : undefined;
      if (editingId && !existing) throw new Error("ฉบับร่างเปลี่ยนแล้ว · โหลดปฏิทินใหม่และลองอีกครั้ง");
      const result = existing
        ? await editCalendarItem(existing.id, { ...parsed.data, expectedRevision: existing.revision }, session)
        : await createCalendarItem(parsed.data, session);
      setSelectedId(result.item.id); setMessage("บันทึกฉบับร่างในปฏิทินแล้ว · ยังไม่มีการเผยแพร่ภายนอก");
      setFormOpen(false); setEditingId(""); setDraft(emptyDraft()); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกไม่ได้"); }
    finally { setBusy(false); }
  }

  async function runAction(task: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setMessage("");
    try { await task(); setMessage(success); await refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "รายการเปลี่ยนแล้ว · โหลดปฏิทินใหม่และตรวจสอบ"); }
    finally { setBusy(false); }
  }

  async function showHistory(item: CalendarItem) {
    try { const result = await getCalendarRevisions(item.id); setHistory(result.revisions); }
    catch { setError("เปิดประวัติการแก้ไขไม่ได้"); }
  }

  function editSelected(item: CalendarItem) {
    setDraft({
      campaignId: item.campaignId, channel: item.channel, contentType: item.contentType, scheduledAt: item.scheduledAt,
      localTime: utcToBangkokInput(item.scheduledAt), assignedUserId: item.assignedUserId, mediaAssetId: item.mediaAssetId,
      titleTh: item.titleTh, titleEn: item.titleEn, captionTh: item.captionTh, captionEn: item.captionEn,
      hookTh: item.hookTh, hookEn: item.hookEn, ctaTh: item.ctaTh, ctaEn: item.ctaEn,
      hashtagsText: item.hashtags.join(" "), series: item.series, reviewNotes: item.reviewNotes,
    });
    setEditingId(item.id); setFormOpen(true); setError("");
  }

  async function copyContent(item: CalendarItem) {
    try {
      await navigator.clipboard.writeText([item.hookTh, item.titleTh, item.captionTh, item.ctaTh, item.hashtags.join(" ")].filter(Boolean).join("\n\n"));
      setMessage("คัดลอกข้อความภาษาไทยแล้ว"); setError("");
    } catch { setError("คัดลอกไม่ได้ · ตรวจสอบสิทธิ์ Clipboard ของเบราว์เซอร์"); }
  }

  function exportPackage(item: CalendarItem) {
    const content = JSON.stringify({ item: { ...item }, previewFormats: ["facebook-landscape", "instagram-square", "instagram-portrait", "vertical-reel-story"] }, null, 2);
    const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `nonna-content-${item.id}.json`; anchor.click();
    globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const byDate = useMemo(() => {
    const grouped = new Map<string, CalendarItem[]>();
    for (const item of items) grouped.set(bangkokDate(item.scheduledAt), [...(grouped.get(bangkokDate(item.scheduledAt)) ?? []), item]);
    return grouped;
  }, [items]);
  const monthGrid = useMemo(() => {
    const first = `${cursor.slice(0, 7)}-01`;
    const day = new Date(`${first}T00:00:00Z`).getUTCDay();
    const start = addDays(first, -(day + 6) % 7);
    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
  }, [cursor]);
  const visibleDates = view === "week"
    ? Array.from({ length: 7 }, (_, index) => addDays(dateWindow.start, index))
    : view === "list" ? Array.from({ length: (Date.parse(`${dateWindow.end}T00:00:00Z`) - Date.parse(`${dateWindow.start}T00:00:00Z`)) / 86_400_000 }, (_, index) => addDays(dateWindow.start, index))
      : monthGrid;

  return (
    <section className="calendar-workspace" aria-labelledby="calendar-title">
      <header className="admin-page-heading">
        <p className="admin-kicker">NONNA · {mode === "studio" ? "CONTENT STUDIO" : "CONTENT CALENDAR"} · LOCAL</p>
        <h1 id="calendar-title">{mode === "studio" ? "สตูดิโอผลิตเนื้อหา" : "ปฏิทินเนื้อหา"}</h1>
        <p>{mode === "studio" ? "เขียน ตรวจตัวอย่าง และส่งออกชุดเนื้อหา · การเผยแพร่จริงยังทำผ่านเครื่องมือแพลตฟอร์มด้วยตนเอง" : "วางแผนเวลา เจ้าของงาน และสถานะการตรวจ · ไม่มีการเผยแพร่อัตโนมัติไปยังแพลตฟอร์ม"}</p>
      </header>
      <div className="calendar-toolbar">
        {mode === "calendar" && <div className="calendar-view-switch" role="group" aria-label="รูปแบบปฏิทิน">
          {([["month", "เดือน"], ["week", "สัปดาห์"], ["list", "รายการ"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>)}
        </div>}
        <div className="calendar-date-nav"><button type="button" aria-label="ช่วงก่อนหน้า" onClick={() => move(-1)}>‹</button><strong>{dayLabel(dateWindow.start)} – {dayLabel(addDays(dateWindow.end, -1))}</strong><button type="button" aria-label="ช่วงถัดไป" onClick={() => move(1)}>›</button><button type="button" onClick={() => setCursor(bangkokToday())}>วันนี้</button></div>
        {canWrite && <button className="calendar-primary" type="button" onClick={() => { setEditingId(""); setDraft(emptyDraft()); setFormOpen((open) => !open); setError(""); }}>＋ สร้างเนื้อหา</button>}
      </div>
      <div className="calendar-filters">
        <label>ช่องทาง<select value={filters.channel} onChange={(event) => setFilters((current) => ({ ...current, channel: event.target.value }))}><option value="">ทุกช่องทาง</option>{CampaignChannelSchema.options.map((channel) => <option key={channel} value={channel}>{channelNames[channel]}</option>)}</select></label>
        <label>แคมเปญ<select value={filters.campaignId} onChange={(event) => setFilters((current) => ({ ...current, campaignId: event.target.value }))}><option value="">ทุกแคมเปญ</option>{options?.campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.titleTh}</option>)}</select></label>
        <label>สถานะ<select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}><option value="">ทุกสถานะ</option>{Object.entries(statusNames).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>
      </div>
      {error && <p role="alert" className="calendar-message calendar-message--error">{error}</p>}
      {message && <p role="status" className="calendar-message">{message}</p>}
      {formOpen && <form className="calendar-form" onSubmit={(event) => void save(event)}>
        <div className="calendar-form__heading"><div><p className="admin-kicker">LOCAL · SYNTHETIC DRAFT</p><h2>{editingId ? "แก้ไขเนื้อหาฉบับร่าง" : "เพิ่มรายการในปฏิทิน"}</h2></div><button type="button" className="calendar-close" onClick={() => { setFormOpen(false); setEditingId(""); }}>ปิด</button></div>
        <div className="calendar-form-grid">
          <label>หัวข้อภาษาไทย<input required maxLength={200} value={draft.titleTh} onChange={(event) => patchDraft("titleTh", event.target.value)} /></label>
          <label>หัวข้อภาษาอังกฤษ<input maxLength={200} value={draft.titleEn ?? ""} onChange={(event) => patchDraft("titleEn", event.target.value || null)} /></label>
          <label>ประเภท<select value={draft.contentType} onChange={(event) => patchDraft("contentType", event.target.value)}>{CalendarContentTypeSchema.options.map((type) => <option key={type} value={type}>{typeNames[type]}</option>)}</select></label>
          <label>ช่องทาง<select value={draft.channel} onChange={(event) => patchDraft("channel", event.target.value)}>{CampaignChannelSchema.options.map((channel) => <option key={channel} value={channel}>{channelNames[channel]}</option>)}</select></label>
          <label>เวลาที่วางแผน · กรุงเทพฯ<input type="datetime-local" required value={draft.localTime} onChange={(event) => patchDraft("localTime", event.target.value)} /></label>
          <label>เจ้าของงาน<select value={draft.assignedUserId ?? ""} onChange={(event) => patchDraft("assignedUserId", event.target.value || null)}><option value="">ยังไม่มอบหมาย</option>{options?.assignees.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.role}</option>)}</select></label>
          <label>แคมเปญที่เกี่ยวข้อง<select value={draft.campaignId ?? ""} onChange={(event) => patchDraft("campaignId", event.target.value || null)}><option value="">ไม่ระบุ</option>{options?.campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.titleTh}</option>)}</select></label>
          <label>ภาพที่อนุมัติสำหรับสภาพแวดล้อมนี้<select value={draft.mediaAssetId ?? ""} onChange={(event) => patchDraft("mediaAssetId", event.target.value || null)}><option value="">ไม่เลือกภาพ</option>{options?.media.map((media) => <option key={media.id} value={media.id}>{media.alt} · {media.id}</option>)}</select></label>
          <label>หัวเปิดเรื่องภาษาไทย<input maxLength={500} value={draft.hookTh} onChange={(event) => patchDraft("hookTh", event.target.value)} /></label>
          <label>หัวเปิดเรื่องภาษาอังกฤษ<input maxLength={500} value={draft.hookEn} onChange={(event) => patchDraft("hookEn", event.target.value)} /></label>
          <label className="calendar-wide">คำบรรยายภาษาไทย<textarea rows={3} maxLength={5000} value={draft.captionTh} onChange={(event) => patchDraft("captionTh", event.target.value)} /></label>
          <label className="calendar-wide">คำบรรยายภาษาอังกฤษ<textarea rows={3} maxLength={5000} value={draft.captionEn} onChange={(event) => patchDraft("captionEn", event.target.value)} /></label>
          <label>คำเชิญให้ดำเนินการภาษาไทย<input maxLength={500} value={draft.ctaTh} onChange={(event) => patchDraft("ctaTh", event.target.value)} /></label>
          <label>คำเชิญให้ดำเนินการภาษาอังกฤษ<input maxLength={500} value={draft.ctaEn} onChange={(event) => patchDraft("ctaEn", event.target.value)} /></label>
          <label>แฮชแท็ก · คั่นด้วยเว้นวรรคหรือบรรทัดใหม่<input maxLength={2500} value={draft.hashtagsText} onChange={(event) => patchDraft("hashtagsText", event.target.value)} placeholder="#NONNA #MomentsAtNONNA" /></label>
          <label>ชุดเนื้อหา · ข้อเสนอ<input list="calendar-series-list" maxLength={100} value={draft.series ?? ""} onChange={(event) => patchDraft("series", event.target.value || null)} /><datalist id="calendar-series-list"><option value="Moments at NONNA" /><option value="Inside NONNA's Kitchen" /><option value="Humans of NONNA" /><option value="A Date at NONNA" /><option value="NONNA After Dark" /><option value="NONNA Stories" /></datalist></label>
          <label className="calendar-wide">หมายเหตุสำหรับผู้ตรวจ<textarea rows={2} maxLength={3000} value={draft.reviewNotes} onChange={(event) => patchDraft("reviewNotes", event.target.value)} /></label>
        </div>
        <p className="calendar-caution">เนื้อหาเป็นฉบับร่างในเครื่องเท่านั้น · ตรวจสิทธิ์และคำกล่าวอ้างก่อนใช้งานจริง · ระบบไม่ส่งหรือเผยแพร่เนื้อหา</p>
        <button type="submit" className="calendar-primary" disabled={busy}>{busy ? "กำลังบันทึก…" : editingId ? "บันทึกการแก้ไข" : "บันทึกฉบับร่าง"}</button>
      </form>}
      {mode === "studio" ? <div className="studio-content-list" role="group" aria-label="รายการเนื้อหาสำหรับผลิต">
        {items.length === 0 && <p className="calendar-message">ไม่มีเนื้อหาในช่วงนี้ · สร้างฉบับร่างเพื่อเริ่มผลิต</p>}
        {items.map((item) => <button type="button" key={item.id} aria-pressed={selectedId === item.id} onClick={() => { setSelectedId(item.id); setHistory([]); }}>
          <time dateTime={item.scheduledAt}>{dayLabel(bangkokDate(item.scheduledAt))} · {timeLabel(item.scheduledAt)}</time>
          <strong>{item.titleTh}</strong>
          <small>{channelNames[item.channel]} · {statusNames[item.status]}{item.isSynthetic ? " · สังเคราะห์" : ""}</small>
        </button>)}
      </div> : <div className={`calendar-grid calendar-grid--${view}`}>
        {view === "month" && ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."].map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
        {visibleDates.map((date) => {
          const events = byDate.get(date) ?? [];
          return <section key={date} className={`calendar-day${date.slice(0, 7) === cursor.slice(0, 7) ? "" : " calendar-day--outside"}`} aria-label={dayLabel(date)}>
            <h2>{dayLabel(date)}</h2>
            {events.length === 0 ? view !== "month" && <p className="calendar-empty-day">ไม่มีรายการ</p> : events.map((item) => <button key={item.id} type="button" className={`calendar-event calendar-event--${item.status}${selectedId === item.id ? " is-selected" : ""}`} onClick={() => { setSelectedId(item.id); setHistory([]); }} aria-pressed={selectedId === item.id}>
              <time dateTime={item.scheduledAt}>{timeLabel(item.scheduledAt)}</time><strong>{item.titleTh}</strong><small>{channelNames[item.channel]} · {statusNames[item.status]}</small>
            </button>)}
          </section>;
        })}
      </div>}
      {items.length === 0 && mode === "calendar" && <p className="calendar-message">ไม่มีเนื้อหาในช่วงเวลานี้ · สร้างฉบับร่างเพื่อเริ่มวางแผน</p>}
      {selected && <section className="calendar-detail" aria-labelledby="calendar-detail-title">
        <div className="calendar-detail__heading"><div><p className="admin-kicker">{typeNames[selected.contentType]} · {channelNames[selected.channel]} · Revision {selected.revision}</p><h2 id="calendar-detail-title">{selected.titleTh}</h2><p>{selected.titleEn}</p></div><span className={`calendar-status calendar-status--${selected.status}`}>{statusNames[selected.status]}{selected.isSynthetic ? " · สังเคราะห์" : ""}</span></div>
        <p className="calendar-detail__time">{dayLabel(bangkokDate(selected.scheduledAt))} · {timeLabel(selected.scheduledAt)} · Asia/Bangkok</p>
        {selected.campaignTitleTh && <p>แคมเปญ: {selected.campaignTitleTh}</p>}
        {selected.assignedUserName && <p>เจ้าของงาน: {selected.assignedUserName}</p>}
        {selected.series && <p>ชุดเนื้อหา: {selected.series}</p>}
        <div className="studio-preview-tools">
          <div className="calendar-view-switch" role="group" aria-label="รูปแบบตัวอย่างแพลตฟอร์ม">
            {([["facebook", "Facebook แนวนอน"], ["square", "Instagram จัตุรัส"], ["portrait", "Instagram แนวตั้ง"], ["vertical", "Reels / Story"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={previewFormat === key} onClick={() => setPreviewFormat(key)}>{label}</button>)}
          </div>
          <article className={`studio-preview-card studio-preview-card--${previewFormat}${selected.mediaPreviewUrl && !previewFailed ? "" : " studio-preview-card--no-media"}`} aria-label={`ตัวอย่าง ${selected.channel}`}>
            {selected.mediaPreviewUrl && !previewFailed
              ? <img src={selected.mediaPreviewUrl} alt={selected.mediaAlt ?? ""} loading="lazy" onError={() => setFailedPreviewUrl(selected.mediaPreviewUrl ?? "")} />
              : selected.mediaAssetId && <p className="studio-media-fallback">ภาพที่เลือกยังไม่พร้อมใช้งานในสภาพแวดล้อมนี้</p>}
            <div><small>{selected.series || "NONNA · LOCAL DRAFT"}</small>{selected.hookTh && <p>{selected.hookTh}</p>}<h3>{selected.titleTh}</h3><p>{selected.captionTh}</p>{selected.ctaTh && <strong>{selected.ctaTh}</strong>}{selected.hashtags.length > 0 && <small>{selected.hashtags.join(" ")}</small>}</div>
          </article>
        </div>
        {(selected.hookTh || selected.hookEn) && <p className="calendar-caption">{selected.hookTh}{selected.hookEn ? ` · ${selected.hookEn}` : ""}</p>}
        {selected.captionTh && <p className="calendar-caption">{selected.captionTh}</p>}
        {selected.ctaTh && <p>CTA: {selected.ctaTh}{selected.ctaEn ? ` · ${selected.ctaEn}` : ""}</p>}
        {selected.hashtags.length > 0 && <p>{selected.hashtags.join(" ")}</p>}
        {selected.reviewNotes && <p className="calendar-review-notes">หมายเหตุผู้ตรวจ: {selected.reviewNotes}</p>}
        {selected.status === "draft" && canWrite && <div className="calendar-actions">
          <button type="button" disabled={busy} onClick={() => editSelected(selected)}>แก้ไขเนื้อหา</button>
          <label>เปลี่ยนเวลาวางแผน<input aria-label="เวลาใหม่ · กรุงเทพฯ" type="datetime-local" value={utcToBangkokInput(selected.scheduledAt)} onChange={(event) => { setItems((current) => current.map((item) => item.id === selected.id ? { ...item, scheduledAt: bangkokInputToUtc(event.target.value) ?? item.scheduledAt } : item)); }} /></label>
          <button type="button" disabled={busy} onClick={() => void runAction(() => rescheduleCalendarItem(selected, selected.scheduledAt, session), "ปรับเวลาในฉบับร่างแล้ว")}>บันทึกเวลาใหม่</button>
          <button type="button" disabled={busy} onClick={() => void runAction(() => transitionCalendarItem(selected, "submit", session), "ส่งฉบับร่างเข้าตรวจแล้ว")}>ส่งตรวจ</button>
        </div>}
        {selected.status === "review" && canApprove && <button type="button" className="calendar-primary" disabled={busy} onClick={() => void runAction(() => transitionCalendarItem(selected, "approve", session), "อนุมัติเนื้อหาในเครื่องแล้ว")}>อนุมัติฉบับ</button>}
        {selected.status === "approved" && canApprove && <button type="button" className="calendar-primary" disabled={busy} onClick={() => void runAction(() => transitionCalendarItem(selected, "record-publication", session), "บันทึกการเผยแพร่ด้วยตนเองแล้ว")}>บันทึกว่าเผยแพร่ผ่านเครื่องมือภายนอกแล้ว</button>}
        <div className="calendar-export-actions">
          <button type="button" onClick={() => void copyContent(selected)}>คัดลอกข้อความภาษาไทย</button>
          <button type="button" onClick={() => exportPackage(selected)}>ส่งออกชุดเนื้อหา JSON</button>
          {selected.mediaPreviewUrl && !previewFailed && (selected.status === "approved" || selected.status === "published") && <a href={selected.mediaPreviewUrl} download={`nonna-media-${selected.mediaAssetId}`}>ดาวน์โหลดภาพที่อนุมัติสำหรับสภาพแวดล้อมนี้</a>}
        </div>
        <div className="calendar-history-actions"><button type="button" onClick={() => void showHistory(selected)}>ประวัติฉบับแก้ไข</button>{selected.publishedAt && <p>เวลาบันทึกการเผยแพร่: {new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date(selected.publishedAt))} · ไม่มีการเชื่อมต่อแพลตฟอร์ม</p>}</div>
        {history.length > 0 && <ol className="calendar-history">{history.map((entry) => <li key={entry.revision}>Revision {entry.revision} · {statusNames[entry.state as CalendarItem["status"]]} · {new Intl.DateTimeFormat("th-TH", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date(entry.createdAt))}</li>)}</ol>}
      </section>}
    </section>
  );
}
