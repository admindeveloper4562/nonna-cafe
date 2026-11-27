import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Link, useLocation } from "react-router";
import type { MediaAsset } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { ActionLink, ResponsivePhoto } from "../../../packages/ui/src";
import { mediaManifest } from "../../../src/media/manifest";

export type Page =
  | "home"
  | "story"
  | "menu"
  | "experiences"
  | "gallery"
  | "reservations"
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
  events: "/events",
  journal: "/journal",
  visit: "/visit",
  contact: "/contact",
  privacy: "/policies/privacy",
  terms: "/policies/terms",
};

const assetById = new Map<string, MediaAsset>(mediaManifest.assets.map((asset) => [asset.id, asset]));
const featuredPhotos = mediaManifest.assets.map((asset) => asset.id);
const menuItems: { page: Page; label: keyof typeof copy.th }[] = [
  { page: "story", label: "navStory" },
  { page: "menu", label: "navMenu" },
  { page: "experiences", label: "navExperiences" },
  { page: "gallery", label: "navGallery" },
  { page: "visit", label: "navVisit" },
];
const StatusPage = lazy(() => import("./StatusPage"));

export function App() {
  return (
    <LazyMotion features={domAnimation}>
      <BrowserRouter>
        <SiteExperience />
      </BrowserRouter>
    </LazyMotion>
  );
}

function SiteExperience() {
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const locale: Locale = location.pathname === "/en" || location.pathname.startsWith("/en/") ? "en" : "th";
  const routePath = normalizePath(locale === "en" ? location.pathname.slice(3) || "/" : location.pathname);
  const page = useMemo(() => pageForPath(routePath), [routePath]);
  const text = copy[locale];
  const selected = selectedId ? assetById.get(selectedId) : undefined;
  const selectedIndex = selected ? featuredPhotos.indexOf(selected.id) : -1;

  useEffect(() => {
    document.documentElement.lang = locale === "th" ? "th-TH" : "en";
    const metadata = metadataFor(page, locale);
    document.title = metadata.title;
    setMeta("description", metadata.description);
    setLink("canonical", undefined, `${window.location.origin}${localizedPath(locale, pagePaths[page as Exclude<Page, "not-found">] ?? "/")}`);
    setLink("alternate", "th-TH", `${window.location.origin}${localizedPath("th", pagePaths[page as Exclude<Page, "not-found">] ?? "/")}`);
    setLink("alternate", "en", `${window.location.origin}${localizedPath("en", pagePaths[page as Exclude<Page, "not-found">] ?? "/")}`);
    setLink("alternate", "x-default", `${window.location.origin}/`);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [locale, page, reduceMotion]);

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (!selected && dialog.current?.open) dialog.current.close();
  }, [selected]);

  const openPhoto = (assetId: string) => setSelectedId(assetId);
  const movePhoto = (step: number) => {
    const nextIndex = (selectedIndex + step + featuredPhotos.length) % featuredPhotos.length;
    setSelectedId(featuredPhotos[nextIndex]);
  };

  return (
    <div className={`site site--${locale}`}>
      <a className="skip-link" href="#main-content">{locale === "th" ? "ข้ามไปยังเนื้อหาหลัก" : "Skip to content"}</a>
      <p className="prototype-note"><span aria-hidden="true" />{text.concept}</p>
      <SiteHeader locale={locale} page={page} path={location.pathname} />
      <AnimatePresence mode="wait" initial={false}>
        <m.main
          id="main-content"
          key={`${locale}-${page}`}
          initial={false}
          animate={{ y: 0 }}
          exit={reduceMotion ? { y: 0 } : { y: -10 }}
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
        >
          {page === "home" && <HomePage locale={locale} onPhotoOpen={openPhoto} />}
          {page === "story" && <StoryPage locale={locale} onPhotoOpen={openPhoto} />}
          {page === "experiences" && <ExperiencesPage locale={locale} onPhotoOpen={openPhoto} />}
          {page === "gallery" && <GalleryPage locale={locale} onPhotoOpen={openPhoto} />}
          {page !== "home" && page !== "story" && page !== "experiences" && page !== "gallery" && (
            <Suspense fallback={<section className="status-page page-width"><p role="status">{text.loading}</p></section>}>
              <StatusPage locale={locale} page={page} homePath={localizedPath(locale, "/")} />
            </Suspense>
          )}
        </m.main>
      </AnimatePresence>
      <SiteFooter locale={locale} />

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

function SiteHeader({ locale, page, path }: { locale: Locale; page: Page; path: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const text = copy[locale];
  const close = () => dialog.current?.close();

  return (
    <header className="site-header">
      <Link className="wordmark" to={localizedPath(locale, "/")}>
        <span className="wordmark__thai">นอนนา</span>
        <span className="wordmark__latin">NONNA · ISAN COUNTRYSIDE</span>
      </Link>
      <nav className="desktop-nav" aria-label={text.mainNavigation}>
        {menuItems.map((item) => (
          <Link key={item.page} to={localizedPath(locale, pagePaths[item.page as Exclude<Page, "not-found">])} aria-current={page === item.page ? "page" : undefined}>
            {text[item.label]}
          </Link>
        ))}
      </nav>
      <div className="header-actions">
        <LocaleSelector locale={locale} path={path} />
        <Link className="header-reserve" to={localizedPath(locale, pagePaths.reservations)}>{text.reserve}<span aria-hidden="true">↗</span></Link>
      </div>
      <button className="menu-toggle" type="button" aria-haspopup="dialog" aria-label={text.menuLabel} onClick={() => dialog.current?.showModal()}>
        <span /><span />
      </button>
      <dialog className="mobile-navigation" ref={dialog} aria-label={text.mainNavigation} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="mobile-navigation__top">
          <Link className="wordmark wordmark--mobile" to={localizedPath(locale, "/")} onClick={close}>
            <span className="wordmark__thai">นอนนา</span><span className="wordmark__latin">NONNA · ISAN COUNTRYSIDE</span>
          </Link>
          <button type="button" onClick={close}>{text.close}<span aria-hidden="true">×</span></button>
        </div>
        <nav aria-label={text.mainNavigation}>
          {menuItems.map((item, index) => (
            <Link key={item.page} to={localizedPath(locale, pagePaths[item.page as Exclude<Page, "not-found">])} onClick={close}>
              <span>0{index + 1}</span>{text[item.label]}<span aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
        <LocaleSelector locale={locale} path={path} onSelect={close} />
        <p>{text.pending}</p>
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
  const food = ["FB-000011", "FB-000035", "IG-000025", "FB-000041"];
  const gallery = ["FB-000015", "FB-000024", "FB-000036"];
  const reduceMotion = useReducedMotion();

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <m.div className="hero__media" initial={{ scale: 1.045 }} animate={{ scale: 1 }} transition={{ duration: reduceMotion ? 0 : 1.15, ease: [0.22, 1, 0.36, 1] }}>
          <ResponsivePhoto asset={hero} locale={locale} className="hero__photo" imageClassName="hero__image" sizes="100vw" priority decorative />
        </m.div>
        <div className="hero__veil" aria-hidden="true" />
        <m.div className="hero__content page-width" initial={{ y: 16 }} animate={{ y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.7, delay: reduceMotion ? 0 : 0.12, ease: "easeOut" }}>
          <p className="eyebrow">{text.heroKicker}</p>
          <h1 id="hero-title">{text.heroTitleFirst}<br /><span>{text.heroTitleSecond}</span></h1>
          <p className="hero__description">{text.heroIntro}</p>
          <div className="hero__actions">
            <ActionLink href="#featured-gallery">{text.browse}</ActionLink>
            <Link className="quiet-link" to={localizedPath(locale, pagePaths.story)}>{text.story}<span aria-hidden="true">↗</span></Link>
          </div>
        </m.div>
        <p className="hero__caption">FB-000012 · {text.pending}</p>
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
        <span className="field-section__caption">FB-000024 · {text.pending}</span>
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
  return (
    <article className="editorial-page story-page">
      <div className="editorial-hero page-width">
        <div className="editorial-hero__copy">
          <p className="eyebrow eyebrow--dark">01 / {text.storyKicker}</p>
          <h1>{text.storyPage}</h1>
          <p>{text.storyBody}</p>
        </div>
        <PhotoButton assetId="FB-000025" locale={locale} onOpen={onPhotoOpen} className="editorial-hero__photo" sizes="(max-width: 820px) 100vw, 55vw" />
      </div>
      <section className="story-page__body section-pad">
        <div className="narrow-copy page-width">
          <p className="eyebrow eyebrow--dark">NONNA · ISAN COUNTRYSIDE</p>
          <h2>{text.storyTitle}</h2>
          <p>{text.storyBody}</p>
          <p className="pending-copy">{text.pending}</p>
        </div>
      </section>
      <VisitSection locale={locale} />
    </article>
  );
}

function ExperiencesPage({ locale, onPhotoOpen }: { locale: Locale; onPhotoOpen: (id: string) => void }) {
  const text = copy[locale];
  return (
    <article className="editorial-page experiences-page">
      <div className="experiences-heading page-width">
        <p className="eyebrow eyebrow--dark">02 / {text.countrysideKicker}</p>
        <h1>{text.experiencePage}</h1>
        <p>{text.pending}</p>
      </div>
      <div className="experience-feature page-width">
        <PhotoButton assetId="FB-000036" locale={locale} onOpen={onPhotoOpen} className="experience-feature__photo" sizes="(max-width: 820px) 100vw, 68vw" />
        <div className="experience-feature__copy">
          <span className="section-index">01 / 03</span>
          <h2>{text.countrysideTitle}</h2>
          <p>{text.countrysideBody}</p>
        </div>
      </div>
      <div className="experience-pair page-width">
        <PhotoButton assetId="FB-000071" locale={locale} onOpen={onPhotoOpen} className="experience-pair__photo" sizes="(max-width: 720px) 88vw, 42vw" label={text.night} />
        <PhotoButton assetId="FB-000022" locale={locale} onOpen={onPhotoOpen} className="experience-pair__photo" sizes="(max-width: 720px) 88vw, 42vw" label={text.night} />
      </div>
      <div className="page-width experiences-page__note"><p>{text.pending}</p></div>
    </article>
  );
}

function GalleryPage({ locale, onPhotoOpen }: { locale: Locale; onPhotoOpen: (id: string) => void }) {
  const text = copy[locale];
  return (
    <article className="gallery-page">
      <div className="gallery-page__heading page-width">
        <p className="eyebrow eyebrow--dark">03 / {text.galleryKicker}</p>
        <h1>{text.galleryPage}</h1>
        <p>{text.pending}</p>
      </div>
      <div className="gallery-masonry page-width">
        {featuredPhotos.map((id, index) => (
          <PhotoButton
            key={id}
            assetId={id}
            locale={locale}
            onOpen={onPhotoOpen}
            className={`masonry-photo masonry-photo--${(index % 5) + 1}`}
            sizes="(max-width: 720px) 82vw, (max-width: 1100px) 46vw, 30vw"
            label={String(index + 1).padStart(2, "0")}
          />
        ))}
      </div>
      <p className="page-width gallery-page__note">{text.footerNote}</p>
    </article>
  );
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

function SiteFooter({ locale }: { locale: Locale }) {
  const text = copy[locale];
  return (
    <footer className="site-footer">
      <div className="site-footer__main page-width">
        <Link className="wordmark wordmark--footer" to={localizedPath(locale, "/")}>
          <span className="wordmark__thai">นอนนา</span><span className="wordmark__latin">NONNA · ISAN COUNTRYSIDE</span>
        </Link>
        <p>{text.locationPending}</p>
        <a className="back-to-top" href="#main-content">{locale === "th" ? "กลับขึ้นด้านบน" : "Back to top"}<span aria-hidden="true">↑</span></a>
      </div>
      <div className="site-footer__bottom page-width">
        <p>{text.footerNote}</p>
        <nav aria-label={locale === "th" ? "นโยบาย" : "Policies"}>
          <Link to={localizedPath(locale, pagePaths.privacy)}>{text.privacyPage}</Link>
          <Link to={localizedPath(locale, pagePaths.terms)}>{text.termsPage}</Link>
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
    gallery: copy[locale].galleryPage, reservations: copy[locale].reservationsPage,
    events: copy[locale].eventsPage, journal: copy[locale].journalPage, visit: copy[locale].visitPage,
    contact: copy[locale].contactPage, privacy: copy[locale].privacyPage, terms: copy[locale].termsPage,
    "not-found": copy[locale].notFoundTitle,
  };
  return {
    title: `${labels[page]} · NONNA`,
    description: copy[locale].metaDescription,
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
