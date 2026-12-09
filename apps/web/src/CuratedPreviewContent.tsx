import { useState } from "react";
import type { CuratedDetails, CuratedPage } from "../../../src/shared/staging-curated-content";
import "./curated-preview-content.css";

function reviewNotice(locale: "th" | "en") {
  return locale === "th" ? "ข้อมูลผ่านการตรวจทานสำหรับตัวอย่างส่วนตัว · อ่านอย่างเดียว ยังไม่เผยแพร่จริง"
    : "Reviewed private staging content · Read only, not published for public use.";
}

function CuratedPhoto({ photo, locale }: { photo: CuratedPage["photos"][number]; locale: "th" | "en" }) {
  const [failed, setFailed] = useState(false);
  return <figure className="curated-preview-photo">
    {failed ? <p className="curated-preview-photo__unavailable" role="status">{locale === "th" ? "ไม่สามารถโหลดภาพได้" : "Photo unavailable"}</p>
      : <img src={photo.src} alt={photo.alt} width={photo.width} height={photo.height}
        loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
    <figcaption>{photo.alt}</figcaption>
  </figure>;
}

export function CuratedPreviewPage({ page }: { page: CuratedPage }) {
  return <article className="editorial-page cms-public-page curated-preview-page"><div className="page-width">
    <p className="eyebrow eyebrow--dark">NONNA</p>
    <p className="curated-preview-note" role="note">{reviewNotice(page.locale)}</p>
    <h1>{page.title}</h1>
    {page.paragraphs.map((paragraph, index) => <p className="cms-public-page__description" key={index}>{paragraph}</p>)}
    {page.photos.length > 0 && <section aria-label={page.locale === "th" ? "ภาพร้านที่ตรวจทานแล้ว" : "Reviewed restaurant photographs"}>
      <div className="curated-preview-grid">
        {page.photos.map((photo) => <CuratedPhoto key={photo.src} photo={photo} locale={page.locale} />)}
      </div>
    </section>}
  </div></article>;
}

export function CuratedPreviewDetails({ details, compact = false }: { details: CuratedDetails; compact?: boolean }) {
  const thai = details.locale === "th";
  const days = thai ? ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const links = Object.entries(details.socialLinks).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return <div className={compact ? "curated-preview-contact" : "curated-preview-details"}>
    <p className="curated-preview-note" role="note">{reviewNotice(details.locale)}</p>
    <p>{details.displayName}</p>
    <address>{details.address}</address>
    {details.phone && <p>{thai ? "โทรศัพท์" : "Public phone"}: {details.phone}</p>}
    {details.directionsUrl && <p><a href={details.directionsUrl} target="_blank" rel="noopener noreferrer">{thai ? "เปิดแผนที่" : "Open map"}</a></p>}
    {!compact && <dl className="visit-settings">
      <div><dt>{thai ? "เวลาเปิดตามปกติ" : "Regular opening hours"}</dt><dd><ul>
        {[...details.openingHours].sort((a, b) => a.weekday - b.weekday).map((day) => <li key={day.weekday}>
          <span>{days[day.weekday]}</span><span>{day.status === "open" ? `${day.opensAt}–${day.closesAt}` : thai ? "ปิด" : "Closed"}</span>
        </li>)}
      </ul></dd></div>
      {details.parking && <div><dt>{thai ? "ที่จอดรถ" : "Parking"}</dt><dd>{details.parking}</dd></div>}
    </dl>}
    {links.length > 0 && <nav aria-label={thai ? "ช่องทางสังคม" : "Social links"} className="curated-preview-social">
      {links.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{name === "line" ? "LINE" : name[0].toUpperCase() + name.slice(1)}</a>)}
    </nav>}
    {!compact && <p>{thai ? "ข้อมูลนี้สำหรับตรวจสอบเท่านั้น ไม่เปิดรับการจอง ส่งข้อความ หรือชำระเงิน" : "Information for review only. Bookings, messages and payments are disabled."}</p>}
  </div>;
}
