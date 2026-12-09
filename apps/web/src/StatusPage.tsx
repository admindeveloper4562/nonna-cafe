import { stagingWebsiteReadCredentials } from "../../../src/client/staging-website-credentials";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PublicRestaurantSettingsSchema, type PublicRestaurantSettings } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { analyticsEnabled } from "../../../src/client/analytics-enabled";
import type { Page } from "./App";
import { trackPublicEvent } from "../../../src/client/analytics";
import { curatedWebsiteDocument, loadPreviewRestaurantDetails } from "../../../src/client/staging-curated-content";
import type { CuratedDetails } from "../../../src/shared/staging-curated-content";
import { CuratedPreviewDetails } from "./CuratedPreviewContent";

export default function StatusPage({ locale, page, homePath }: { locale: Locale; page: Page; homePath: string }) {
  const text = copy[locale];
  const title: Record<Page, string> = {
    home: "", story: text.storyPage, menu: text.menuPage, experiences: text.experiencePage,
    gallery: text.galleryPage, reservations: text.reservationsPage, feedback: text.feedbackPage, promotions: text.navPromotions, events: text.eventsPage,
    journal: text.journalPage, visit: text.visitPage, contact: text.contactPage,
    privacy: text.privacyPage, terms: text.termsPage, "not-found": text.notFoundTitle,
  };
  if (page === "not-found") {
    return <section className="status-page page-width"><p className="eyebrow eyebrow--dark">404 / NONNA</p><h1>{text.notFoundTitle}</h1><p>{import.meta.env.DEV ? text.notFoundBody : text.unavailable}</p><Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link></section>;
  }
  if (page === "visit") return <VisitPage locale={locale} homePath={homePath} />;
  if (!import.meta.env.DEV) {
    return <section className="status-page page-width"><p className="eyebrow eyebrow--dark">NONNA</p><h1>{locale === "th" ? "กำลังจัดเตรียมข้อมูล" : "Information is being prepared"}</h1><p>{locale === "th" ? "ข้อมูลสำหรับหน้านี้ยังไม่พร้อมเผยแพร่" : "Approved information for this page is not available yet."}</p><Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link></section>;
  }
  return (
    <section className="status-page page-width">
      <p className="eyebrow eyebrow--dark">{text.development}</p>
      <h1>{title[page]}</h1>
      <p className="status-page__lead">{text.unavailable}</p>
      <p>{text.pending}</p>
      <Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link>
    </section>
  );
}

export function VisitPage({ locale, homePath, headingLevel = 1 }: { locale: Locale; homePath: string; headingLevel?: 1 | 2 }) {
  const [settings, setSettings] = useState<PublicRestaurantSettings | null>(null);
  const [curated, setCurated] = useState<CuratedDetails | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    if (curatedWebsiteDocument()) {
      const controller = new AbortController();
      void loadPreviewRestaurantDetails(locale, controller.signal).then((result) => {
        if (!active) return;
        setSettings(result?.kind === "published" ? result.value : null);
        setCurated(result?.kind === "curated" ? result.value : null);
        setLoaded(true);
      }).catch(() => { if (active) { setSettings(null); setCurated(null); setLoaded(true); } });
      return () => { active = false; controller.abort(); };
    }
    void fetch(`/api/v1/public/restaurant-settings?locale=${locale}`, { mode: "same-origin", credentials: stagingWebsiteReadCredentials(), referrerPolicy: "no-referrer" })
      .then(async (response) => response.ok ? PublicRestaurantSettingsSchema.parse(await response.json()) : null)
      .then((value) => { if (active) { setSettings(value); setLoaded(true); } })
      .catch(() => { if (active) { setSettings(null); setLoaded(true); } });
    return () => { active = false; };
  }, [locale]);
  const text = copy[locale];
  const days = locale === "th" ? ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return <section className="status-page visit-page page-width">
    <p className="eyebrow eyebrow--dark">{text.visitKicker}</p>
    <Heading>{text.visitPage}</Heading>
    {!curated && (!settings || settings.synthetic) && <p className="status-page__lead">{text.visitBody}</p>}
    {!loaded && <p role="status">{text.loading}</p>}
    {curated && <CuratedPreviewDetails details={curated} />}
    {settings && <>
      {settings.synthetic && <p className="feedback-synthetic">{text.settingsSampleNotice}</p>}
      <dl className="visit-settings">
        <div><dt>{text.location}</dt><dd>{settings.address ?? text.locationPending}</dd></div>
        <div><dt>{text.hours}</dt><dd><ul>{settings.openingHours.map((day) => <li key={day.weekday}><span>{days[day.weekday]}</span><span>{day.status === "open" ? `${day.opensAt}–${day.closesAt}` : day.status === "closed" ? (locale === "th" ? "ปิด" : "Closed") : text.detailsPending}</span></li>)}</ul></dd></div>
        <div><dt>{locale === "th" ? "วันหยุดและเวลาเปิดพิเศษ" : "Holiday and special hours"}</dt><dd>{settings.dateOverrides?.length
          ? <ul>{settings.dateOverrides.map((override) => <li key={override.date}><span>{new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${override.date}T00:00:00Z`))}</span><span>{override.status === "closed" ? (locale === "th" ? "ปิด" : "Closed") : override.status === "open" ? `${override.opensAt}–${override.closesAt}` : text.detailsPending}</span></li>)}</ul>
          : text.detailsPending}</dd></div>
        <div><dt>{locale === "th" ? "ติดต่อ" : "Contact"}</dt><dd>{settings.phone && <a href={`tel:${settings.phone}`}>{settings.phone}</a>}{settings.phone && settings.email && " · "}{settings.email && <a href={`mailto:${settings.email}`}>{settings.email}</a>}{!settings.phone && !settings.email && text.detailsPending}</dd></div>
        <div><dt>{locale === "th" ? "เส้นทาง" : "Directions"}</dt><dd>{settings.directionsUrl ? <a href={settings.directionsUrl} target="_blank" rel="noreferrer" onClick={analyticsEnabled ? () => trackPublicEvent("directions_click", locale === "th" ? "th-TH" : "en", "/visit") : undefined}>{locale === "th" ? "เปิดแผนที่" : "Open map"}</a> : text.detailsPending}</dd></div>
        <div><dt>{locale === "th" ? "ที่จอดรถ" : "Parking"}</dt><dd>{settings.parkingInstructions ?? text.detailsPending}</dd></div>
        <div><dt>{locale === "th" ? "ช่องทางสังคม" : "Social links"}</dt><dd className="visit-social">{Object.entries(settings.socialLinks).filter((entry): entry is [string, string] => Boolean(entry[1])).map(([name, url]) => <a key={name} href={url} target="_blank" rel="noreferrer">{name}</a>)}{Object.values(settings.socialLinks).every((url) => !url) && text.detailsPending}</dd></div>
      </dl>
      {settings.payment && <section className="visit-payment" aria-labelledby="visit-payment-heading">
        <h2 id="visit-payment-heading">{locale === "th" ? "ช่องทางชำระที่เจ้าของเผยแพร่" : "Owner-published payment methods"}</h2>
        <p>{locale === "th" ? "ข้อมูลนี้เป็นคำแนะนำการชำระที่เผยแพร่โดยเจ้าของร้าน ไม่ใช่หน้าชำระเงินหรือการยืนยันรายการ" : "These are owner-published payment instructions, not a checkout or payment confirmation."}</p>
        <ul>{settings.payment.acceptedMethods.map((method) => <li key={method}>{method === "cash" ? (locale === "th" ? "เงินสด" : "Cash") : method === "promptpay" ? "PromptPay" : (locale === "th" ? "โอนธนาคาร" : "Bank transfer")}</li>)}</ul>
        {(settings.payment.bankName || settings.payment.accountHolderName || settings.payment.bankAccountNumber || settings.payment.promptPayIdentifier) && <dl>
          {settings.payment.bankName && <div><dt>{locale === "th" ? "ธนาคาร" : "Bank"}</dt><dd>{settings.payment.bankName}</dd></div>}
          {settings.payment.accountHolderName && <div><dt>{locale === "th" ? "ชื่อบัญชี" : "Account name"}</dt><dd>{settings.payment.accountHolderName}</dd></div>}
          {settings.payment.bankAccountNumber && <div><dt>{locale === "th" ? "เลขบัญชี" : "Account number"}</dt><dd>{settings.payment.bankAccountNumber}</dd></div>}
          {settings.payment.promptPayIdentifier && <div><dt>PromptPay</dt><dd>{settings.payment.promptPayIdentifier}</dd></div>}
        </dl>}
        {settings.payment.approvedQrUrl && <img src={settings.payment.approvedQrUrl} alt={locale === "th" ? "QR รับชำระที่เจ้าของอนุมัติ" : "Owner-approved payment QR"} loading="lazy" />}
        {settings.payment.instructions && <p>{settings.payment.instructions}</p>}
        {settings.payment.promptPayLedgerMethod && <small>{locale === "th" ? "PromptPay ที่เคลียร์แล้วบันทึกในรายงานการเงินเป็นโอนธนาคาร" : "Settled PromptPay transfers are recorded as bank transfers in financial reports."}</small>}
      </section>}
    </>}
    {loaded && !settings && !curated && <p>{text.unavailable}</p>}
    <Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link>
  </section>;
}
