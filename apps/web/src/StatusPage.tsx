import { Link } from "react-router";
import { copy, type Locale } from "../../../packages/i18n/src";
import type { Page } from "./App";

export default function StatusPage({ locale, page, homePath }: { locale: Locale; page: Page; homePath: string }) {
  const text = copy[locale];
  const title: Record<Page, string> = {
    home: "", story: text.storyPage, menu: text.menuPage, experiences: text.experiencePage,
    gallery: text.galleryPage, reservations: text.reservationsPage, events: text.eventsPage,
    journal: text.journalPage, visit: text.visitPage, contact: text.contactPage,
    privacy: text.privacyPage, terms: text.termsPage, "not-found": text.notFoundTitle,
  };
  if (page === "not-found") {
    return <section className="status-page page-width"><p className="eyebrow eyebrow--dark">404 / NONNA</p><h1>{text.notFoundTitle}</h1><p>{text.notFoundBody}</p><Link className="text-link" to={homePath}>{text.backHome}<span aria-hidden="true">↗</span></Link></section>;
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
