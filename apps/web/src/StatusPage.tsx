import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PublicRestaurantSettingsSchema, type PublicRestaurantSettings } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { analyticsEnabled } from "../../../src/client/analytics-enabled";
import type { Page } from "./App";
import { trackPublicEvent } from "../../../src/client/analytics";

export default function StatusPage({ locale, page, homePath }: { locale: Locale; page: Page; homePath: string }) {
  const text = copy[locale];
  const [visitSettings, setVisitSettings] = useState<PublicRestaurantSettings | null>(null);
  const [visitLoaded, setVisitLoaded] = useState(false);
  useEffect(() => {
    if (page !== "visit") return;
    let active = true;
    void fetch(`/api/v1/public/restaurant-settings?locale=${locale}`, { credentials: "omit", referrerPolicy: "no-referrer" })
      .then(async (response) => response.ok ? PublicRestaurantSettingsSchema.parse(await response.json()) : null)
      .then((settings) => { if (active) { setVisitSettings(settings); setVisitLoaded(true); } })
      .catch(() => { if (active) { setVisitSettings(null); setVisitLoaded(true); } });
    return () => { active = false; };
  }, [locale, page]);
  const title: Record<Page, string> = {
    home: "", story: text.storyPage, menu: text.menuPage, experiences: text.experiencePage,
    gallery: text.galleryPage, reservations: text.reservationsPage, feedback: text.feedbackPage, promotions: text.navPromotions, events: text.eventsPage,
    journal: text.journalPage, visit: text.visitPage, contact: text.contactPage,
    privacy: text.privacyPage, terms: text.termsPage, "not-found": text.notFoundTitle,
  };
  if (page === "not-found") {
    return <section className="status-page page-width"><p className="eyebrow eyebrow--dark">404 / NONNA</p><h1>{text.notFoundTitle}</h1><p>{text.notFoundBody}</p><Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link></section>;
  }
  if (page === "visit") return <VisitPage locale={locale} settings={visitSettings} loaded={visitLoaded} homePath={homePath} />;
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

function VisitPage({ locale, settings, loaded, homePath }: { locale: Locale; settings: PublicRestaurantSettings | null; loaded: boolean; homePath: string }) {
  const text = copy[locale];
  const days = locale === "th" ? ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return <section className="status-page visit-page page-width">
    <p className="eyebrow eyebrow--dark">{text.visitKicker}</p>
    <h1>{text.visitPage}</h1>
    <p className="status-page__lead">{text.visitBody}</p>
    {!loaded && <p role="status">{text.loading}</p>}
    {settings && <>
      <p className="feedback-synthetic">{locale === "th" ? "ข้อมูลสังเคราะห์จากการตั้งค่าในเครื่อง ไม่ใช่ข้อมูลร้านที่อนุมัติ" : "Synthetic local settings, not restaurant-approved information."}</p>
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
        <p>{locale === "th" ? "ข้อมูลนี้เป็นคำแนะนำที่เผยแพร่จากการตั้งค่าในเครื่อง ไม่ใช่หน้าชำระเงินหรือการยืนยันรายการ" : "These are published local payment instructions, not a checkout or payment confirmation."}</p>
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
    {loaded && !settings && <p>{text.unavailable}</p>}
    <Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link>
  </section>;
}
