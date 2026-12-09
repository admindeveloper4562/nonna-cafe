import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Link, useLocation } from "react-router";
import type { ContentBlock, PublicMenuResponse, PublicPage, PublicRestaurantSettings, PublicWebsiteNavigation, ResponsiveMediaAsset } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { ActionLink, ResponsivePhoto } from "../../../packages/ui/src";
import { analyticsEnabled } from "../../../src/client/analytics-enabled";
import { getPublicRestaurantSettings, getPublicWebsiteNavigation } from "../../../src/client/business-settings-api";
import { publicMediaAssets } from "../../../src/media/publicManifest";
import { curatedWebsiteDocument, fetchCuratedPage, loadPreviewRestaurantDetails } from "../../../src/client/staging-curated-content";
import { CuratedPageSlugSchema, type CuratedDetails, type CuratedPage } from "../../../src/shared/staging-curated-content";
import { CuratedPreviewPage, CuratedPreviewDetails } from "./CuratedPreviewContent";

export type Page =
  | "home"
  | "story"
  | "menu"
  | "experiences"
  | "gallery"
  | "reservations"
  | "feedback"
  | "promotions"
  | "events"
  | "journal"
  | "visit"
  | "contact"
  | "privacy"
  | "terms"
  | "not-found";

const pagePaths: Record<Exclude<Page, "not-found">, string> = {
  home: "/",
  story: "/our-story",
  menu: "/menu",
  experiences: "/experiences",
  gallery: "/gallery",
  reservations: "/reservations",
  feedback: "/feedback",
  promotions: "/promotions",
  events: "/events",
  journal: "/journal",
  visit: "/visit",
  contact: "/contact",
  privacy: "/policies/privacy",
  terms: "/policies/terms",
};

const cmsRouteSlugs: Partial<Record<Exclude<Page, "not-found">, string>> = {
  story: "our-story",
  experiences: "experiences",
  gallery: "gallery",
  events: "events",
  journal: "journal",
  contact: "contact",
  privacy: "privacy",
  terms: "terms",
  visit: "visit",
};
const cmsRouteLabels: Partial<Record<Exclude<Page, "not-found">, keyof typeof copy.th>> = {
  story: "storyPage",
  experiences: "experiencePage",
  gallery: "galleryPage",
  events: "eventsPage",
  journal: "journalPage",
  contact: "contactPage",
  privacy: "privacyPage",
  terms: "termsPage",
  visit: "visitPage",
};

const assetById = new Map<string, ResponsiveMediaAsset>(publicMediaAssets.map((asset) => [asset.id, asset]));
const featuredPhotos = publicMediaAssets.map((asset) => asset.id);
const menuItems: { page: Page; label: keyof typeof copy.th }[] = [
  { page: "story", label: "navStory" },
  { page: "menu", label: "navMenu" },
  { page: "experiences", label: "navExperiences" },
  { page: "gallery", label: "navGallery" },
  { page: "promotions", label: "navPromotions" },
  { page: "visit", label: "navVisit" },
];
const StatusPage = lazy(() => import("./StatusPage"));
const PublishedVisitPage = lazy(() => import("./StatusPage").then((module) => ({ default: module.VisitPage })));
const MenuPage = lazy(() => import("./MenuPage").then((module) => ({ default: module.MenuPage })));
const ReservationPage = lazy(() => import("./ReservationPage").then((module) => ({ default: module.ReservationPage })));
const FeedbackPage = lazy(() => import("./FeedbackPage").then((module) => ({ default: module.FeedbackPage })));
const PromotionsPage = lazy(() => import("./PromotionsPage").then((module) => ({ default: module.PromotionsPage })));
const OrderPage = lazy(() => import("./OrderPage").then((module) => ({ default: module.OrderPage })));
const StoryView = lazy(() => import("./PublicEditorialViews").then((module) => ({ default: module.StoryView })));
const GalleryView = lazy(() => import("./PublicEditorialViews").then((module) => ({ default: module.GalleryView })));
const AnalyticsPageView = analyticsEnabled ? lazy(() => import("./AnalyticsPageView").then((module) => ({ default: module.AnalyticsPageView }))) : null;
const AdminApp = lazy(() => import("../../admin/src/AdminApp").then((module) => ({ default: module.AdminApp })));
const StaffApp = lazy(() => import("../../staff/src/StaffApp").then((module) => ({ default: module.StaffApp })));
const ContactPageView = lazy(() => import("./ContactPage").then((module) => ({ default: module.ContactPage })));

export function App() {
  return <BrowserRouter><SiteExperience /></BrowserRouter>;
}

function SiteExperience() {
  const location = useLocation();
  // Presentation only. The server grants read access independently after the wall.
  const websitePreview = document.querySelector('meta[name="nonna-staging-website"][content="read-only"]') !== null;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [siteNavigation, setSiteNavigation] = useState<PublicWebsiteNavigation | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const locale: Locale = location.pathname === "/en" || location.pathname.startsWith("/en/") ? "en" : "th";
  const isAdminRoute = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  const isStaffRoute = location.pathname === "/staff" || location.pathname.startsWith("/staff/");
  const routePath = normalizePath(locale === "en" ? location.pathname.slice(3) || "/" : location.pathname);
  const guestOrderLocator = /^\/order\/([a-f0-9]{48})$/.exec(routePath)?.[1] ?? null;
  const page = useMemo(() => pageForPath(routePath), [routePath]);
  const cmsSlug = page === "not-found"
    ? /^\/([a-z0-9-]{1,80})$/.exec(routePath)?.[1] ?? null
    : cmsRouteSlugs[page] ?? null;
  const text = copy[locale];
  const selected = selectedId ? assetById.get(selectedId) : undefined;
  const selectedIndex = selected ? featuredPhotos.indexOf(selected.id) : -1;

  useEffect(() => {
    document.documentElement.lang = locale === "th" ? "th-TH" : "en";
    if (isAdminRoute || isStaffRoute) {
      document.title = isAdminRoute ? "NONNA · Admin (local)" : "NONNA · Staff (local)";
      setMeta("robots", "noindex, nofollow");
      return;
    }
    if (guestOrderLocator) {
      document.title = locale === "th" ? "สั่งอาหารที่โต๊ะ · NONNA" : "Order at your table · NONNA";
      setMeta("robots", "noindex, nofollow");
      return;
    }
    const metadata = metadataFor(page, locale);
    document.title = metadata.title;
    setMeta("description", metadata.description);
    const canonicalPath = page === "not-found" ? routePath : pagePaths[page];
    setLink("canonical", undefined, `${window.location.origin}${localizedPath(locale, canonicalPath)}`);
    setLink("alternate", "th-TH", `${window.location.origin}${localizedPath("th", canonicalPath)}`);
    setLink("alternate", "en", `${window.location.origin}${localizedPath("en", canonicalPath)}`);
    setLink("alternate", "x-default", `${window.location.origin}/`);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [isAdminRoute, isStaffRoute, locale, page, reduceMotion, routePath, guestOrderLocator]);

  useEffect(() => {
    let active = true;
    void getPublicWebsiteNavigation(locale).then((result) => { if (active) setSiteNavigation(result); })
      .catch(() => { if (active) setSiteNavigation(null); });
    return () => { active = false; };
  }, [locale]);

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (!selected && dialog.current?.open) dialog.current.close();
  }, [selected]);

  const openPhoto = (assetId: string) => {
    if (analyticsEnabled && page === "gallery") {
      void import("../../../src/client/analytics").then(({ trackPublicEvent }) => trackPublicEvent("gallery_interaction", locale === "th" ? "th-TH" : "en", pagePaths.gallery, assetId));
    }
    setSelectedId(assetId);
  };
  const movePhoto = (step: number) => {
    const nextIndex = (selectedIndex + step + featuredPhotos.length) % featuredPhotos.length;
    setSelectedId(featuredPhotos[nextIndex]);
  };

  if (isAdminRoute) {
    return <Suspense fallback={<main className="admin-loading" role="status">กำลังเปิดพื้นที่จัดการ…</main>}><AdminApp /></Suspense>;
  }
  if (isStaffRoute) return <Suspense fallback={<main className="staff-loading" role="status">กำลังเปิดพื้นที่ทีมงาน…</main>}><StaffApp /></Suspense>;
  if (guestOrderLocator && websitePreview) return <PreviewUnavailable locale={locale} />;
  if (guestOrderLocator) return <Suspense fallback={<main className="guest-order" role="status">{locale === "th" ? "กำลังตรวจสอบเซสชันโต๊ะ…" : "Checking this table session…"}<h1>{locale === "th" ? "ยินดีต้อนรับ" : "Welcome"}</h1></main>}><OrderPage locator={guestOrderLocator} locale={locale} /></Suspense>;

  return (
    <div className={`site site--${locale}`}>
      {!websitePreview && AnalyticsPageView && page !== "not-found" && <Suspense fallback={null}><AnalyticsPageView
        locale={locale === "th" ? "th-TH" : "en"}
        routeId={pagePaths[page]}
        locationKey={location.key}
        menu={page === "menu"}
        reservation={page === "reservations"}
      /></Suspense>}
      <a className="skip-link" href="#main-content">{locale === "th" ? "ข้ามไปยังเนื้อหาหลัก" : "Skip to content"}</a>
      {import.meta.env.DEV && <p className="prototype-note"><span aria-hidden="true" />{text.concept}</p>}
      {websitePreview && <p className="prototype-note" role="note">{locale === "th" ? "ตัวอย่างเว็บไซต์ส่วนตัว · อ่านอย่างเดียว ไม่เปิดให้บริการจริง" : "Private staging website · Read only; not open for business."}</p>}
      <SiteHeader locale={locale} page={page} path={location.pathname} navigation={siteNavigation} websitePreview={websitePreview} />
      <main id="main-content" className="page-transition" key={`${locale}-${page}-${routePath}`}>
          {page === "home" && (import.meta.env.DEV
            ? <HomePage locale={locale} onPhotoOpen={openPhoto} />
            : <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}>
                <PublishedPageRoute locale={locale} slug="home" unpublishedPage={websitePreview ? "home" : undefined} homePath={localizedPath(locale, "/")} onPhotoOpen={openPhoto} />
              </Suspense>)}
          {page === "story" && import.meta.env.DEV && <StoryPage locale={locale} onPhotoOpen={openPhoto} />}
          {page === "menu" && <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}><MenuPage locale={locale} /></Suspense>}
          {websitePreview && ["reservations", "feedback", "promotions"].includes(page) && <PreviewUnavailable locale={locale} />}
          {!websitePreview && page === "reservations" && <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}><ReservationPage locale={locale} /></Suspense>}
          {!websitePreview && page === "feedback" && <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}><FeedbackPage locale={locale} /></Suspense>}
          {!websitePreview && page === "promotions" && <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}><PromotionsPage locale={locale} /></Suspense>}
          {page === "gallery" && import.meta.env.DEV && <GalleryPage locale={locale} onPhotoOpen={openPhoto} />}
          {cmsSlug && <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}>
            {(!import.meta.env.DEV || !["story", "gallery"].includes(page)) && <PublishedPageRoute key={`${locale}:${cmsSlug}`} locale={locale} slug={cmsSlug} unpublishedPage={page === "not-found" ? undefined : page} homePath={localizedPath(locale, "/")} onPhotoOpen={openPhoto} />}
          </Suspense>}
          {websitePreview && page === "contact" && <Suspense fallback={<p role="status">{text.loading}</p>}>
            <PublishedVisitPage locale={locale} homePath={localizedPath(locale, "/")} headingLevel={2} />
            <p className="page-width" role="note">{locale === "th" ? "ไม่เปิดรับการส่งข้อความในตัวอย่างนี้" : "Message submission is disabled in this Preview."}</p>
          </Suspense>}
          {!websitePreview && page === "contact" && <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}><ContactPageView locale={locale} /></Suspense>}
          {page !== "home" && page !== "story" && page !== "menu" && page !== "reservations" && page !== "feedback" && page !== "promotions" && page !== "experiences" && page !== "gallery" && !cmsSlug && (
            <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}>
              <StatusPage locale={locale} page={page} homePath={localizedPath(locale, "/")} />
            </Suspense>
          )}
        </main>
      <SiteFooter locale={locale} navigation={siteNavigation} />

      <dialog
        className="lightbox"
        ref={dialog}
        aria-labelledby="lightbox-title"
        onClose={() => setSelectedId(null)}
        onClick={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") movePhoto(1);
          if (event.key === "ArrowLeft") movePhoto(-1);
        }}
      >
        {selected && (
          <div className="lightbox__inner">
            <div className="lightbox__topline">
              <p id="lightbox-title">{selected.alt[locale]}</p>
              <button className="lightbox__close" type="button" aria-label={text.closePhoto} onClick={() => setSelectedId(null)}>×</button>
            </div>
            <div className="lightbox__image-frame">
              <ResponsivePhoto asset={selected} locale={locale} imageClassName="lightbox__image" sizes="90vw" />
            </div>
            <div className="lightbox__controls">
              <button type="button" onClick={() => movePhoto(-1)}>{text.previous}</button>
              <span>{String(selectedIndex + 1).padStart(2, "0")} / {String(featuredPhotos.length).padStart(2, "0")}</span>
              <button type="button" onClick={() => movePhoto(1)}>{text.next}</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function PreviewUnavailable({ locale }: { locale: Locale }) {
  return <section className="status-page page-width"><h1>{locale === "th" ? "ยังไม่เปิดให้บริการ" : "Not available in Preview"}</h1><p>{locale === "th" ? "เว็บไซต์นี้สำหรับตรวจสอบเท่านั้น ไม่รับจอง สั่งซื้อ ชำระเงิน ส่งข้อความ หรือความคิดเห็น" : "This website is for private review only. Bookings, ordering, payments, messages and feedback are disabled."}</p><Link to={localizedPath(locale, "/menu")}>{copy[locale].menuPage}</Link></section>;
}

function SiteHeader({ locale, page, path, navigation, websitePreview = false }: { locale: Locale; page: Page; path: string; navigation: PublicWebsiteNavigation | null; websitePreview?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const text = copy[locale];
  const close = () => dialog.current?.close();
  const headerLinks = navigation?.locale === locale ? navigation.headerLinks : menuItems.map((item) => ({
    path: pagePaths[item.page as Exclude<Page, "not-found">], label: text[item.label],
  }));
  const activePath = page === "not-found" ? normalizePath(locale === "en" ? path.slice(3) || "/" : path) : pagePaths[page as Exclude<Page, "not-found">];

  return (
    <header className={`site-header${page === "home" && !websitePreview ? "" : " site-header--light"}`}>
      <Link className="wordmark" to={localizedPath(locale, "/")}>
        <span className="wordmark__thai">นอนนา</span>
        <span className="wordmark__latin">{import.meta.env.DEV ? "NONNA · ISAN COUNTRYSIDE" : "NONNA"}</span>
      </Link>
      <nav className="desktop-nav" aria-label={text.mainNavigation}>
        {headerLinks.map((item) => (
          <Link key={item.path} to={localizedPath(locale, item.path)} aria-current={activePath === item.path ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="header-actions">
        <LocaleSelector locale={locale} path={path} />
        {!websitePreview && <Link className="header-reserve" to={localizedPath(locale, pagePaths.reservations)}>{text.reserve}<span aria-hidden="true">↗</span></Link>}
      </div>
      <button className="menu-toggle" type="button" aria-haspopup="dialog" aria-label={text.menuLabel} onClick={() => dialog.current?.showModal()}>
        <span /><span />
      </button>
      <dialog className="mobile-navigation" ref={dialog} aria-label={text.mainNavigation} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="mobile-navigation__top">
          <Link className="wordmark wordmark--mobile" to={localizedPath(locale, "/")} onClick={close}>
            <span className="wordmark__thai">นอนนา</span><span className="wordmark__latin">{import.meta.env.DEV ? "NONNA · ISAN COUNTRYSIDE" : "NONNA"}</span>
          </Link>
          <button type="button" onClick={close}>{text.close}<span aria-hidden="true">×</span></button>
        </div>
        <nav aria-label={text.mainNavigation}>
          {headerLinks.map((item, index) => (
            <Link key={item.path} to={localizedPath(locale, item.path)} onClick={close}>
              <span>0{index + 1}</span>{item.label}<span aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
        <LocaleSelector locale={locale} path={path} onSelect={close} />
        {import.meta.env.DEV && <p>{text.pending}</p>}
      </dialog>
    </header>
  );
}

function LocaleSelector({ locale, path, onSelect }: { locale: Locale; path: string; onSelect?: () => void }) {
  const contentPath = normalizePath(path === "/en" || path.startsWith("/en/") ? path.slice(3) || "/" : path);
  return (
    <nav className="locale-selector" aria-label={copy[locale].language}>
      <Link to={localizedPath("th", contentPath)} lang="th" aria-current={locale === "th" ? "page" : undefined} onClick={onSelect}>{copy[locale].thai}</Link>
      <span aria-hidden="true">/</span>
      <Link to={localizedPath("en", contentPath)} lang="en" aria-current={locale === "en" ? "page" : undefined} onClick={onSelect}>EN</Link>
    </nav>
  );
}

function HomePage({ locale, onPhotoOpen }: { locale: Locale; onPhotoOpen: (id: string) => void }) {
  const text = copy[locale];
  const hero = assetById.get("FB-000012");
  const food = ["FB-000029", "FB-000035", "IG-000025", "FB-000041"];
  const gallery = ["FB-000015", "FB-000024", "FB-000036"];

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__media hero__media--reveal">
          <ResponsivePhoto asset={hero} locale={locale} className="hero__photo" imageClassName="hero__image" sizes="100vw" priority decorative />
        </div>
        <div className="hero__veil" aria-hidden="true" />
        <div className="hero__content hero__content--reveal page-width">
          <p className="eyebrow">{text.heroKicker}</p>
          <h1 id="hero-title">{text.heroTitleFirst}<br /><span>{text.heroTitleSecond}</span></h1>
          <p className="hero__description">{text.heroIntro}</p>
          <div className="hero__actions">
            <ActionLink href="#featured-gallery">{text.browse}</ActionLink>
            <Link className="quiet-link" to={localizedPath(locale, pagePaths.story)}>{text.story}<span aria-hidden="true">↗</span></Link>
          </div>
        </div>
        <a className="hero__scroll" href="#introduction"><span aria-hidden="true" />{text.scroll}</a>
        <span className="hero__folio" aria-hidden="true">01 — 04</span>
      </section>

      <section className="story-section section-pad" id="introduction" aria-labelledby="story-title">
        <div className="story-layout page-width">
          <div className="story-index"><span>01</span><i aria-hidden="true" /></div>
          <div className="story-copy">
            <p className="eyebrow eyebrow--dark">{text.storyKicker}</p>
            <h2 id="story-title">{text.storyTitle}</h2>
            <p>{text.storyBody}</p>
            <Link className="text-link" to={localizedPath(locale, pagePaths.story)}>{text.story}<span aria-hidden="true">↗</span></Link>
          </div>
          <PhotoButton assetId="FB-000025" locale={locale} onOpen={onPhotoOpen} className="story-photo" sizes="(max-width: 820px) 86vw, 38vw" />
          <div className="story-side-note"><span>ISAN COUNTRYSIDE</span><span>THAILAND</span></div>
        </div>
      </section>

      <section className="food-section section-pad" id="menu" aria-labelledby="food-title">
        <div className="page-width">
          <SectionHeading index="02" eyebrow={text.foodKicker} title={text.foodTitle} note={text.foodBody} id="food-title" />
          <div className="food-grid">
            {food.map((id, index) => (
              <PhotoButton key={id} assetId={id} locale={locale} onOpen={onPhotoOpen} className={`food-photo food-photo--${index + 1}`} sizes="(max-width: 720px) 78vw, 32vw" />
            ))}
          </div>
          <p className="image-disclaimer"><span aria-hidden="true">✳</span>{text.photos} · {text.pending}</p>
        </div>
      </section>

      <section className="field-section" aria-labelledby="field-title">
        <ResponsivePhoto asset={assetById.get("FB-000024")} locale={locale} className="field-section__photo" imageClassName="field-section__image" sizes="100vw" decorative />
        <div className="field-section__veil" aria-hidden="true" />
        <div className="field-section__copy page-width">
          <p className="eyebrow">{text.countrysideKicker}</p>
          <h2 id="field-title">{text.countrysideTitle}</h2>
          <p>{text.countrysideBody}</p>
          <Link className="quiet-link quiet-link--light" to={localizedPath(locale, pagePaths.experiences)}>{copy[locale].experiencePage}<span aria-hidden="true">↗</span></Link>
        </div>
      </section>

      <section className="day-night-section section-pad" aria-labelledby="day-night-title">
        <div className="page-width">
          <SectionHeading index="03" eyebrow={text.galleryKicker} title={text.dayNightTitle} id="day-night-title" />
          <div className="day-night-grid">
            <PhotoButton assetId="FB-000014" locale={locale} onOpen={onPhotoOpen} className="day-night-photo day-night-photo--day" sizes="(max-width: 820px) 88vw, 54vw" label={text.day} />
            <PhotoButton assetId="FB-000020" locale={locale} onOpen={onPhotoOpen} className="day-night-photo day-night-photo--night" sizes="(max-width: 820px) 88vw, 44vw" label={text.night} />
          </div>
          <div className="day-night-labels"><span>{text.day}</span><span>{text.night}</span></div>
        </div>
      </section>

      <section className="featured-gallery section-pad" id="featured-gallery" aria-labelledby="gallery-title">
        <div className="page-width">
          <SectionHeading index="04" eyebrow={text.galleryKicker} title={text.galleryTitle} id="gallery-title" />
          <div className="featured-gallery__grid">
            {gallery.map((id, index) => <PhotoButton key={id} assetId={id} locale={locale} onOpen={onPhotoOpen} className={`gallery-photo gallery-photo--${index + 1}`} sizes="(max-width: 720px) 80vw, 33vw" />)}
          </div>
          <div className="gallery-link-row"><Link className="text-link" to={localizedPath(locale, pagePaths.gallery)}>{text.seeGallery}<span aria-hidden="true">↗</span></Link></div>
        </div>
      </section>

      <VisitSection locale={locale} />
    </>
  );
}

function StoryPage({ locale, onPhotoOpen }: { locale: Locale; onPhotoOpen: (id: string) => void }) {
  const text = copy[locale];
  const [published, setPublished] = useState<PublicPage | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void import("../../../src/client/public-api")
      .then(({ fetchPublicPage }) => fetchPublicPage("our-story", locale === "th" ? "th-TH" : "en", controller.signal))
      .then(setPublished).catch(() => { if (!controller.signal.aborted) setPublished(null); });
    return () => controller.abort();
  }, [locale]);
  const cmsContent = published && <section className="cms-experiences page-width" aria-label={locale === "th" ? "เนื้อหาที่จัดการจากระบบ" : "CMS published content"}>
        <article className="cms-experiences__item">
          {published.synthetic && <p className="content-development-note" role="note">{text.menuSampleNotice}</p>}
          <h2>{published.title}</h2>
          {published.description && <p>{published.description}</p>}
          <PublishedContentBlocks page={published} locale={locale} onPhotoOpen={onPhotoOpen} />
        </article>
      </section>;
  return <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}>
    <StoryView locale={locale} onPhotoOpen={onPhotoOpen} PhotoButton={PhotoButton} cmsContent={cmsContent} visitContent={<VisitSection locale={locale} />} />
  </Suspense>;
}

function PublishedPageRoute({ locale, slug, unpublishedPage, homePath, onPhotoOpen }: {
  locale: Locale; slug: string; unpublishedPage?: Exclude<Page, "not-found">; homePath: string; onPhotoOpen: (id: string) => void;
}) {
  const [page, setPage] = useState<PublicPage | null>(null);
  const [curated, setCurated] = useState<CuratedPage | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void import("../../../src/client/public-api").then(({ fetchPublicPage, PublicApiError }) =>
      fetchPublicPage(slug, locale === "th" ? "th-TH" : "en", controller.signal).then((result) => {
        if (controller.signal.aborted) return;
        setPage(result);
        document.title = `${result.title} · NONNA`;
        if (result.description) setMeta("description", result.description);
      }).catch(async (reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof PublicApiError && reason.status === 404) {
          const candidate = CuratedPageSlugSchema.safeParse(slug);
          if (candidate.success && curatedWebsiteDocument() && reason.code === "NOT_FOUND"
            && reason.message === "The published page was not found.") {
            try {
              const fallback = await fetchCuratedPage(candidate.data, locale, controller.signal);
              if (controller.signal.aborted) return;
              if (fallback) { setCurated(fallback); document.title = `${fallback.title} · NONNA`; return; }
            } catch { if (!controller.signal.aborted) setError(true); return; }
          }
          setNotFound(true);
        } else setError(true);
      }),
    ).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt, locale, slug]);
  const eyebrow = unpublishedPage ? copy[locale][cmsRouteLabels[unpublishedPage] ?? "journalPage"] : copy[locale].journalPage;
  if (curated) return <><CuratedPreviewPage page={curated} />{slug === "visit" &&
    <Suspense fallback={<p role="status">{copy[locale].loading}</p>}><PublishedVisitPage locale={locale} homePath={homePath} headingLevel={2} /></Suspense>}</>;
  if (notFound) return <StatusPage locale={locale} page={unpublishedPage ?? "not-found"} homePath={homePath} />;
  if (error) return <section className="status-page page-width"><p role="alert">{locale === "th" ? "โหลดเนื้อหาไม่ได้" : "This page could not be loaded."}</p><button type="button" onClick={() => { setPage(null); setCurated(null); setNotFound(false); setError(false); setAttempt((value) => value + 1); }}>{locale === "th" ? "ลองอีกครั้ง" : "Try again"}</button></section>;
  if (!page) return <section className="status-page page-width"><p role="status">{copy[locale].loading}</p></section>;
  return <article className="editorial-page cms-public-page"><div className="page-width">
    {page.synthetic && <p className="content-development-note" role="note">{copy[locale].menuSampleNotice}</p>}
    <p className="eyebrow eyebrow--dark">NONNA · {eyebrow}</p>
    <h1>{page.title}</h1>
    {page.description && <p className="cms-public-page__description">{page.description}</p>}
    <PublishedContentBlocks page={page} locale={locale} onPhotoOpen={onPhotoOpen} />
  </div>{slug === "experiences" && <PublishedExperiences locale={locale} onPhotoOpen={onPhotoOpen} />}
    {slug === "visit" && <Suspense fallback={<section className="status-page page-width"><p role="status">{copy[locale].loading}</p></section>}>
      <PublishedVisitPage locale={locale} homePath={homePath} headingLevel={2} />
    </Suspense>}
  </article>;
}

function PublishedExperiences({ locale, onPhotoOpen }: { locale: Locale; onPhotoOpen: (id: string) => void }) {
  const [pages, setPages] = useState<PublicPage[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void import("../../../src/client/public-api")
      .then(({ fetchPublicExperiences }) => fetchPublicExperiences(locale === "th" ? "th-TH" : "en", controller.signal))
      .then((response) => setPages(response.items)).catch(() => { if (!controller.signal.aborted) setPages([]); });
    return () => controller.abort();
  }, [locale]);
  if (!pages.length) return null;
  return <section className="cms-experiences page-width" aria-label={locale === "th" ? "ประสบการณ์ที่เผยแพร่" : "Published experiences"}>
    {pages.map((page) => <article key={page.slug} className="cms-experiences__item">
      {page.synthetic && <p className="content-development-note" role="note">{copy[locale].menuSampleNotice}</p>}
      <h2>{page.title}</h2>
      {page.description && <p>{page.description}</p>}
      <PublishedContentBlocks page={page} locale={locale} onPhotoOpen={onPhotoOpen} />
    </article>)}
  </section>;
}

function PublishedContentBlocks({ page, locale, onPhotoOpen }: { page: PublicPage; locale: Locale; onPhotoOpen: (id: string) => void }) {
  const [menu, setMenu] = useState<PublicMenuResponse | null>(null);
  const needsMenu = page.blocks.some((block) => block.type === "menu-highlights");
  useEffect(() => {
    if (!needsMenu) return;
    const controller = new AbortController();
    void import("../../../src/client/public-api")
      .then(({ fetchPublicMenu }) => fetchPublicMenu(locale === "th" ? "th-TH" : "en", { signal: controller.signal }))
      .then(setMenu).catch(() => { if (!controller.signal.aborted) setMenu(null); });
    return () => controller.abort();
  }, [locale, needsMenu]);
  return <div className="cms-public-blocks">{page.blocks.map((block, index) => <PublishedBlock key={`${page.slug}-${index}`} block={block} menu={menu} locale={locale} onPhotoOpen={onPhotoOpen} />)}</div>;
}

function PublishedBlock({ block, menu, locale, onPhotoOpen }: { block: ContentBlock; menu: PublicMenuResponse | null; locale: Locale; onPhotoOpen: (id: string) => void }) {
  if (block.type === "heading") return block.level === 2 ? <h2>{block.text}</h2> : <h3>{block.text}</h3>;
  if (block.type === "paragraph") return <p>{block.text}</p>;
  if (block.type === "image") {
    const asset = assetById.get(block.assetId);
    return <figure className="cms-public-photo">{asset ? <button type="button" aria-label={`${copy[locale].openPhoto}: ${block.alt}`} onClick={() => onPhotoOpen(asset.id)}><ResponsivePhoto asset={asset} locale={locale} alt={block.alt} sizes="(max-width: 760px) 90vw, 70vw" /></button> : <img src={`/media/assets/${encodeURIComponent(block.assetId)}`} alt={block.alt} loading="lazy" />}<figcaption>{block.alt}</figcaption></figure>;
  }
  if (block.type === "gallery") return <div className="cms-public-gallery">{block.assetIds.map((id) => {
    const asset = assetById.get(id);
    return asset ? <button key={id} type="button" aria-label={`${copy[locale].openPhoto}: ${asset.alt[locale]}`} onClick={() => onPhotoOpen(id)}><ResponsivePhoto asset={asset} locale={locale} sizes="(max-width: 700px) 90vw, 32vw" /></button> : <img key={id} src={`/media/assets/${encodeURIComponent(id)}`} alt="" loading="lazy" />;
  })}</div>;
  if (block.type === "menu-highlights") return <div className="cms-menu-highlights">
    {(menu?.items ?? []).filter((item) => block.itemIds.includes(item.id)).map((item) => <article key={item.id}><h3>{item.name}</h3><p>{item.description}</p><strong>{new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-GB", { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(item.priceSatang / 100)}</strong></article>)}
  </div>;
  return block.href.startsWith("/") || block.href.startsWith("#")
    ? <Link className="text-link cms-public-cta" to={block.href}>{block.label}<span aria-hidden="true">↗</span></Link>
    : <a className="text-link cms-public-cta" href={block.href}>{block.label}<span aria-hidden="true">↗</span></a>;
}

function GalleryPage({ locale, onPhotoOpen }: { locale: Locale; onPhotoOpen: (id: string) => void }) {
  const text = copy[locale];
  return <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}>
    <GalleryView locale={locale} onPhotoOpen={onPhotoOpen} PhotoButton={PhotoButton} photoIds={featuredPhotos} />
  </Suspense>;
}

function VisitSection({ locale }: { locale: Locale }) {
  const text = copy[locale];
  return (
    <section className="visit-section section-pad" aria-labelledby="visit-title">
      <div className="visit-layout page-width">
        <div className="visit-copy">
          <p className="eyebrow">{text.visitKicker}</p>
          <h2 id="visit-title">{text.visitTitle}</h2>
          <p>{text.visitBody}</p>
          <Link className="quiet-link quiet-link--light" to={localizedPath(locale, pagePaths.visit)}>{text.viewVisit}<span aria-hidden="true">↗</span></Link>
        </div>
        <dl className="visit-details">
          <div><dt>{text.location}</dt><dd>{text.locationValue}</dd></div>
          <div><dt>{text.hours}</dt><dd>{text.hoursValue}</dd></div>
          <div><dt>{text.booking}</dt><dd>{text.bookingValue}</dd></div>
        </dl>
      </div>
    </section>
  );
}

function SiteFooter({ locale, navigation }: { locale: Locale; navigation: PublicWebsiteNavigation | null }) {
  const text = copy[locale];
  const footerLinks = navigation?.locale === locale ? navigation.footerLinks : [
    { path: pagePaths.feedback, label: text.feedbackPage },
    { path: pagePaths.privacy, label: text.privacyPage },
    { path: pagePaths.terms, label: text.termsPage },
  ];
  const settingsLocale: PublicRestaurantSettings["locale"] = locale === "th" ? "th" : "en";
  const [settingsState, setSettingsState] = useState<{ locale: PublicRestaurantSettings["locale"]; value: PublicRestaurantSettings | null; curated?: CuratedDetails } | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (curatedWebsiteDocument()) {
      void loadPreviewRestaurantDetails(settingsLocale, controller.signal).then((result) => {
        if (active) setSettingsState({ locale: settingsLocale, value: result?.kind === "published" ? result.value : null,
          ...(result?.kind === "curated" ? { curated: result.value } : {}) });
      }).catch(() => { if (active) setSettingsState({ locale: settingsLocale, value: null }); });
      return () => { active = false; controller.abort(); };
    }
    void getPublicRestaurantSettings(settingsLocale)
      .then((result) => { if (active) setSettingsState({ locale: settingsLocale, value: result }); })
      .catch(() => { if (active) setSettingsState({ locale: settingsLocale, value: null }); });
    return () => { active = false; };
  }, [settingsLocale]);
  const settings = settingsState?.locale === settingsLocale ? settingsState.value : null;
  const curatedDetails = settingsState?.locale === settingsLocale ? settingsState.curated : undefined;
  const socials = settings ? Object.entries(settings.socialLinks).filter((entry): entry is [string, string] => Boolean(entry[1])) : [];
  const hasDetails = Boolean(settings && (settings.displayName || settings.phone || settings.email || settings.address || socials.length));
  return (
    <footer className="site-footer">
      <div className="site-footer__main page-width">
        <Link className="wordmark wordmark--footer" to={localizedPath(locale, "/")}>
          <span className="wordmark__thai">นอนนา</span><span className="wordmark__latin">{import.meta.env.DEV ? "NONNA · ISAN COUNTRYSIDE" : "NONNA"}</span>
        </Link>
        <div className="site-footer__contact">
          {curatedDetails ? <CuratedPreviewDetails details={curatedDetails} compact /> : <>
          {settings?.displayName && <p>{settings.displayName}</p>}
          {settings?.address ? <address>{settings.address}</address> : <p>{text.locationPending}</p>}
          {(settings?.phone || settings?.email) && <p>
            {settings.phone && <a href={`tel:${settings.phone}`}>{settings.phone}</a>}
            {settings.phone && settings.email && " · "}
            {settings.email && <a href={`mailto:${settings.email}`}>{settings.email}</a>}
          </p>}
          {socials.length > 0 && <nav aria-label={locale === "th" ? "ช่องทางสังคม" : "Social links"}>
            {socials.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noreferrer">{name === "line" ? "LINE" : name[0]!.toUpperCase() + name.slice(1)}</a>)}
          </nav>}
          {settings?.synthetic && hasDetails && <small role="note">{copy[locale].settingsSampleNotice}</small>}
          </>}
        </div>
        <a className="back-to-top" href="#main-content">{locale === "th" ? "กลับขึ้นด้านบน" : "Back to top"}<span aria-hidden="true">↑</span></a>
      </div>
      <div className="site-footer__bottom page-width">
        {import.meta.env.DEV && <p>{text.footerNote}</p>}
        <nav aria-label={locale === "th" ? "เมนูท้ายหน้า" : "Footer navigation"}>
          {footerLinks.map((link) => <Link key={link.path} to={localizedPath(locale, link.path)}>{link.label}</Link>)}
        </nav>
      </div>
    </footer>
  );
}

function PhotoButton({
  assetId,
  locale,
  onOpen,
  className = "",
  sizes,
  label,
}: {
  assetId: string;
  locale: Locale;
  onOpen: (id: string) => void;
  className?: string;
  sizes?: string;
  label?: string;
}) {
  const asset = assetById.get(assetId);
  if (!asset) return null;
  const accessibleName = `${label ? `${label} · ` : ""}${copy[locale].openPhoto}: ${asset.alt[locale]}`;
  return (
    <button className={`photo-button ${className}`} type="button" onClick={() => onOpen(asset.id)} aria-label={accessibleName}>
      <ResponsivePhoto asset={asset} locale={locale} sizes={sizes} />
      {label && <span className="photo-button__label">{label}</span>}
    </button>
  );
}

function SectionHeading({ index, eyebrow, title, note, id }: { index: string; eyebrow: string; title: string; note?: string; id: string }) {
  return (
    <div className="section-heading">
      <div className="section-heading__marker"><span>{index}</span><i aria-hidden="true" /></div>
      <div className="section-heading__copy">
        <p className="eyebrow eyebrow--dark">{eyebrow}</p>
        <h2 id={id}>{title}</h2>
      </div>
      {note && <p className="section-heading__note">{note}</p>}
    </div>
  );
}

function pageForPath(path: string): Page {
  const found = Object.entries(pagePaths).find(([, target]) => target === path);
  return (found?.[0] as Page | undefined) ?? "not-found";
}

function normalizePath(path: string): string {
  if (!path || path === "/") return "/";
  return path.replace(/\/+$/, "");
}

function localizedPath(locale: Locale, path: string): string {
  const normalized = normalizePath(path);
  return locale === "en" ? `/en${normalized === "/" ? "/" : normalized}` : normalized;
}

function metadataFor(page: Page, locale: Locale) {
  const labels: Record<Page, string> = {
    home: copy[locale].homePageTitle,
    story: copy[locale].storyPage, menu: copy[locale].menuPage, experiences: copy[locale].experiencePage,
    gallery: copy[locale].galleryPage, reservations: copy[locale].reservationsPage, feedback: copy[locale].feedbackPage,
    promotions: copy[locale].navPromotions, events: copy[locale].eventsPage, journal: copy[locale].journalPage, visit: copy[locale].visitPage,
    contact: copy[locale].contactPage, privacy: copy[locale].privacyPage, terms: copy[locale].termsPage,
    "not-found": copy[locale].notFoundTitle,
  };
  return {
    title: !import.meta.env.DEV && page === "home" ? "NONNA" : `${labels[page]} · NONNA`,
    description: import.meta.env.DEV ? copy[locale].metaDescription : "",
  };
}

function setMeta(name: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.name = name;
    document.head.appendChild(element);
  }
  element.content = content;
}

function setLink(rel: string, language: string | undefined, href: string) {
  const selector = language ? `link[rel="${rel}"][hreflang="${language}"]` : `link[rel="${rel}"]`;
  let element = document.head.querySelector<HTMLLinkElement>(selector);
  if (!element) {
    element = document.createElement("link");
    element.rel = rel;
    if (language) element.hreflang = language;
    document.head.appendChild(element);
  }
  element.href = href;
}

export default App;
