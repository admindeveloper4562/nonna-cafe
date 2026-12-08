import { useEffect, useState, type FormEvent } from "react";
import {
  CampaignLinkDestinationSchema, CampaignLinkFieldsSchema, CampaignLinkMediumSchema, CampaignLinkSourceSchema,
  type AdminCampaign, type AdminCampaignLink, type AdminSession,
} from "../../../packages/contracts/src";
import { getAdminCampaigns } from "../../../src/client/campaigns-api";
import { createCampaignLink, getCampaignLinks, transitionCampaignLink } from "../../../src/client/campaign-links-api";
import "./campaign-links.css";

const destinationNames: Record<string, string> = {
  "/": "หน้าแรก · ไทย", "/our-story": "เรื่องราว", "/menu": "เมนู", "/experiences": "ประสบการณ์",
  "/gallery": "แกลเลอรี", "/reservations": "คำขอจอง", "/feedback": "ข้อเสนอแนะ", "/promotions": "โปรโมชัน",
  "/events": "กิจกรรม", "/journal": "บันทึก", "/visit": "การเดินทาง", "/contact": "ติดต่อ", "/policies/privacy": "ความเป็นส่วนตัว", "/policies/terms": "ข้อกำหนด",
  "/en/": "Home · English", "/en/our-story": "Our Story", "/en/menu": "Menu", "/en/experiences": "Experiences",
  "/en/gallery": "Gallery", "/en/reservations": "Reservations", "/en/feedback": "Feedback", "/en/promotions": "Offers",
  "/en/events": "Events", "/en/journal": "Journal", "/en/visit": "Visit", "/en/contact": "Contact",
  "/en/policies/privacy": "Privacy", "/en/policies/terms": "Terms",
};
const sourceNames: Record<(typeof CampaignLinkSourceSchema.options)[number], string> = {
  facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", line: "LINE",
  "google-business-profile": "Google Business Profile", website: "Website", print: "Printed material", event: "Event",
};
const mediumNames: Record<(typeof CampaignLinkMediumSchema.options)[number], string> = {
  "organic-social": "Organic social", "paid-social": "Paid social", "qr-print": "Printed QR", "owned-channel": "Owned channel",
  email: "Email (manual use)", event: "Event", referral: "Referral",
};
const stateNames: Record<AdminCampaignLink["state"], string> = { active: "ใช้งาน", paused: "หยุดชั่วคราว", archived: "เก็บถาวร" };

export function CampaignLinks({ session }: { session: AdminSession }) {
  const [campaigns, setCampaigns] = useState<AdminCampaign[]>([]);
  const [links, setLinks] = useState<AdminCampaignLink[]>([]);
  const [campaignId, setCampaignId] = useState("");
  const [source, setSource] = useState<(typeof CampaignLinkSourceSchema.options)[number]>("facebook");
  const [medium, setMedium] = useState<(typeof CampaignLinkMediumSchema.options)[number]>("organic-social");
  const [destinationPath, setDestinationPath] = useState<(typeof CampaignLinkDestinationSchema.options)[number]>("/promotions");
  const [qr, setQr] = useState<{ code: string; dataUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    const [campaignRows, linkRows] = await Promise.all([getAdminCampaigns(), getCampaignLinks()]);
    setCampaigns(campaignRows);
    setLinks(linkRows);
    if (!campaignId) setCampaignId(campaignRows.find((item) => item.status === "active")?.id ?? "");
  }

  useEffect(() => {
    let mounted = true;
    void Promise.all([getAdminCampaigns(), getCampaignLinks()]).then(([campaignRows, linkRows]) => {
      if (!mounted) return;
      setCampaigns(campaignRows);
      setLinks(linkRows);
      setCampaignId(campaignRows.find((item) => item.status === "active")?.id ?? "");
    }).catch(() => { if (mounted) setError("โหลดลิงก์ไม่ได้ ลองใหม่อีกครั้ง"); });
    return () => { mounted = false; };
  }, []);

  async function generateQr(path: string, code: string) {
    setError("");
    try {
      const { toDataURL } = await import("qrcode");
      const dataUrl = await toDataURL(new URL(path, window.location.origin).href, {
        errorCorrectionLevel: "Q", margin: 2, width: 480, color: { dark: "#263B2A", light: "#FFFFFFFF" },
      });
      setQr({ code, dataUrl });
    } catch {
      setError("สร้างไฟล์ QR ไม่สำเร็จ ลองเปิดอีกครั้ง");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const fields = CampaignLinkFieldsSchema.safeParse({ source, medium, destinationPath });
    const campaign = campaigns.find((item) => item.id === campaignId);
    if (!fields.success || !campaign) { setError("เลือกแคมเปญที่กำลังดำเนินการและใช้ป้ายเนื้อหาที่ไม่มีข้อมูลส่วนบุคคล"); setBusy(false); return; }
    try {
      const created = await createCampaignLink({ ...fields.data, campaignId, expectedCampaignRevision: campaign.revision }, session);
      setMessage("ลิงก์ติดตามถูกบันทึกแล้ว · คลิกเพื่อสร้าง QR เฉพาะเครื่องนี้");
      await refresh(); await generateQr(created.path, created.link.code);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกลิงก์ไม่ได้ ลองโหลดข้อมูลใหม่");
    } finally { setBusy(false); }
  }

  async function changeState(link: AdminCampaignLink, action: "pause" | "resume" | "archive") {
    if (action === "archive" && !window.confirm("เก็บลิงก์นี้ถาวรหรือไม่? QR เดิมจะหยุดทำงาน")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await transitionCampaignLink(link.id, action, link.revision, session);
      setMessage(`ปรับสถานะลิงก์แล้ว · ${stateNames[action === "pause" ? "paused" : action === "resume" ? "active" : "archived"]}`);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ลิงก์เปลี่ยนแล้ว โหลดข้อมูลใหม่ก่อนดำเนินการ"); }
    finally { setBusy(false); }
  }

  const eligibleCampaigns = campaigns.filter((item) => item.status === "active");
  return <section className="campaign-links" aria-labelledby="campaign-links-title">
    <header className="admin-page-heading"><p className="admin-kicker">NONNA · ATTRIBUTION · LOCAL</p><h2 id="campaign-links-title">ลิงก์ติดตามและ QR</h2><p>ลิงก์ใช้เส้นทางภายในที่อนุญาตและสร้าง QR ในเบราว์เซอร์ การคลิกไม่ใช่หลักฐานว่ามีผู้มาเยือนร้าน</p></header>
    {error && <p className="admin-alert" role="alert">{error}</p>}{message && <p className="admin-success" role="status">{message}</p>}
    <div className="campaign-links__layout">
      <form className="campaign-links__form" onSubmit={(event) => void save(event)}>
        <h3>สร้างลิงก์ใหม่</h3>
        {eligibleCampaigns.length ? <label>แคมเปญที่กำลังดำเนินการ<select required value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>{eligibleCampaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.translations.find(({ locale }) => locale === "th-TH")?.title} · {campaign.slug}</option>)}</select></label> : <p className="campaign-links__notice">ต้องมีแคมเปญที่กำลังดำเนินการและมีสิทธิ์เผยแพร่ก่อน</p>}
        <div className="campaign-links__fields">
          <label>แหล่งที่มา<select value={source} onChange={(event) => setSource(event.target.value as typeof source)}>{CampaignLinkSourceSchema.options.map((value) => <option key={value} value={value}>{sourceNames[value]}</option>)}</select></label>
          <label>สื่อ<select value={medium} onChange={(event) => setMedium(event.target.value as typeof medium)}>{CampaignLinkMediumSchema.options.map((value) => <option key={value} value={value}>{mediumNames[value]}</option>)}</select></label>
          <label>หน้าปลายทาง<select value={destinationPath} onChange={(event) => setDestinationPath(event.target.value as typeof destinationPath)}>{CampaignLinkDestinationSchema.options.map((value) => <option key={value} value={value}>{destinationNames[value]} · {value}</option>)}</select></label>
        </div>
        <p className="campaign-links__notice">รหัสเนื้อหา UTM สร้างอัตโนมัติโดยไม่ใช้ข้อมูลบุคคล · ลิงก์บันทึกแหล่งที่มาเท่านั้น ยังไม่มีตัวเลขคลิกหรือผู้มาเยือน</p>
        <button className="marketing-primary" type="submit" disabled={busy || !eligibleCampaigns.length || !session.capabilities.includes("campaigns:write")}>{busy ? "กำลังบันทึก…" : "สร้างลิงก์"}</button>
      </form>
      {qr && <aside className="campaign-links__qr" aria-label="QR สำหรับลิงก์ที่เลือก">
        <img src={qr.dataUrl} alt="QR code สำหรับเปิดลิงก์แคมเปญ" />
        <p>{new URL(`/r/${qr.code}`, window.location.origin).href}</p>
        <div className="campaign-links__qr-actions">
          <a className="campaign-links__download" href={qr.dataUrl} download={`nonna-campaign-${qr.code.slice(0, 8)}.png`}>ดาวน์โหลด PNG</a>
          <button className="campaign-links__print" type="button" onClick={() => window.print()}>พิมพ์ QR</button>
        </div>
      </aside>}
    </div>
    <div className="campaign-links__list"><h3>ลิงก์ที่บันทึกไว้ <span>{links.length}</span></h3>
      {links.length === 0 ? <p>ยังไม่มีลิงก์สำหรับแคมเปญ</p> : links.map((link) => <article key={link.id} className="campaign-links__item">
        <div><p className="admin-kicker">{link.campaignSlug} · {link.contentId}</p><h4>{link.titleThai}</h4><p>{sourceNames[link.source]} / {mediumNames[link.medium]} · {destinationNames[link.destinationPath]}</p><code>{new URL(`/r/${link.code}`, window.location.origin).href}</code></div>
        <span className={`marketing-status marketing-status--${link.state === "active" ? "active" : link.state === "paused" ? "draft" : "ended"}`}>{stateNames[link.state]}</span>
        <div className="campaign-links__actions"><button type="button" disabled={busy} onClick={() => void generateQr(`/r/${link.code}`, link.code)}>แสดง QR</button>
          {link.state === "active" && <button type="button" disabled={busy || !session.capabilities.includes("campaigns:write")} onClick={() => void changeState(link, "pause")}>พักลิงก์</button>}
          {link.state === "paused" && <button type="button" disabled={busy || !session.capabilities.includes("campaigns:write")} onClick={() => void changeState(link, "resume")}>เปิดลิงก์</button>}
          {link.state !== "archived" && <button type="button" disabled={busy || !session.capabilities.includes("campaigns:write")} onClick={() => void changeState(link, "archive")}>เก็บถาวร</button>}
        </div>
      </article>)}
    </div>
  </section>;
}
