import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicMenuItem, PublicMenuResponse } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { ResponsivePhoto } from "../../../packages/ui/src";
import { publicMediaAssets } from "../../../src/media/publicManifest";
import { analyticsEnabled } from "../../../src/client/analytics-enabled";
import { fetchPublicMenu } from "../../../src/client/public-api";
import { trackPublicEvent } from "../../../src/client/analytics";
import { stagingWebsiteReadCredentials } from "../../../src/client/staging-website-credentials";
import { fetchStagingMenuSourceIfEmpty } from "../../../src/client/staging-menu-source";
import type { StagingMenuSource } from "../../../src/shared/staging-menu-source";
import { PdfSourceMenu } from "./PdfSourceMenu";
import "./menu-page.css";

const photos = new Map(publicMediaAssets.map((asset) => [asset.id, asset]));

export function MenuPage({ locale }: { locale: Locale }) {
  return stagingWebsiteReadCredentials() === "same-origin"
    ? <PreviewMenuSelection key={locale} locale={locale} />
    : <PublishedMenuPage locale={locale} />;
}

function PreviewMenuSelection({ locale }: { locale: Locale }) {
  const [result, setResult] = useState<{ source: StagingMenuSource | null } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetchStagingMenuSourceIfEmpty(controller.signal).then((source) => {
      if (!controller.signal.aborted) setResult({ source });
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [attempt]);
  if (result) return result.source ? <PdfSourceMenu source={result.source} locale={locale} /> : <PublishedMenuPage locale={locale} />;
  return <div className="menu-page"><header className="menu-intro page-width"><h1>{copy[locale].menuTitle}</h1>
    {error ? <div className="menu-state menu-state--error" role="alert"><p>{copy[locale].menuLoadError}</p>
      <button type="button" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>{copy[locale].menuRetry}</button></div>
      : <p role="status">{copy[locale].menuLoading}</p>}
  </header></div>;
}

function PublishedMenuPage({ locale }: { locale: Locale }) {
  const text = copy[locale];
  const apiLocale = locale === "th" ? "th-TH" : "en";
  const [menu, setMenu] = useState<PublicMenuResponse | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<PublicMenuItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(false);
      void fetchPublicMenu(apiLocale, { query: search.trim(), category: category || undefined, signal: controller.signal })
        .then(setMenu)
        .catch((reason: unknown) => {
          if (!(reason instanceof DOMException && reason.name === "AbortError")) setError(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 160);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [apiLocale, search, category, attempt]);

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (!selected && dialog.current?.open) dialog.current.close();
  }, [selected]);

  const grouped = useMemo(() => (menu?.categories ?? []).map((item) => ({
    category: item,
    items: (menu?.items ?? []).filter((menuItem) => menuItem.categoryId === item.id),
  })).filter((group) => group.items.length), [menu]);

  return (
    <div className="menu-page">
      <header className="menu-intro page-width">
        <p className="eyebrow eyebrow--dark">{text.menuPage}</p>
        <h1>{text.menuTitle}</h1>
        <p className="menu-intro__lead">{text.menuIntro}</p>
        {menu?.syntheticContent && <p className="menu-sample-notice" role="note">{text.menuSampleNotice}</p>}
      </header>

      <section className="menu-browser" aria-label={text.menuPage}>
        <div className="menu-toolbar">
          <nav className="menu-category-nav" aria-label={locale === "th" ? "หมวดหมู่เมนู" : "Menu categories"}>
            <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>{text.menuAllCategories}</button>
            {menu?.categories.map((item) => (
              <button key={item.id} type="button" aria-pressed={category === item.slug} onClick={() => setCategory(item.slug)}>
                {item.name}
              </button>
            ))}
          </nav>
          <div className="menu-search">
            <label htmlFor="menu-search">{text.menuSearchLabel}</label>
            <input
              id="menu-search"
              type="search"
              placeholder={text.menuSearchPlaceholder}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="menu-results page-width" aria-busy={loading}>
          {loading && <p className="menu-state" role="status">{text.menuLoading}</p>}
          {error && (
            <div className="menu-state menu-state--error" role="alert">
              <p>{text.menuLoadError}</p>
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>{text.menuRetry}</button>
            </div>
          )}
          {!loading && !error && menu && menu.items.length === 0 && (
            <div className="menu-state">
              <h2>{menu.categories.length ? text.menuEmptyTitle : text.menuNotReady}</h2>
              {menu.categories.length > 0 && <p>{text.menuEmptyBody}</p>}
            </div>
          )}
          {!error && grouped.map(({ category: group, items }) => (
            <section className="menu-group" key={group.id} aria-labelledby={`menu-group-${group.slug}`}>
              <div className="menu-group__heading">
                <span>{String(group.sortOrder + 1).padStart(2, "0")}</span>
                <h2 id={`menu-group-${group.slug}`}>{group.name}</h2>
                <span>{items.length} {text.menuCount}</span>
              </div>
              {group.description && <p className="menu-group__description">{group.description}</p>}
              <div className="menu-grid">
                {items.map((item) => <MenuCard key={item.id} item={item} locale={locale} onOpen={() => {
                  if (analyticsEnabled) trackPublicEvent("menu_item_interaction", apiLocale, "/menu", item.id);
                  setSelected(item);
                }} />)}
              </div>
            </section>
          ))}
        </div>
      </section>

      <dialog
        className="menu-dialog"
        ref={dialog}
        aria-labelledby="menu-detail-title"
        onClose={() => setSelected(null)}
        onClick={(event) => { if (event.target === event.currentTarget) setSelected(null); }}
      >
        {selected && (
          <article className="menu-detail">
            <button className="menu-detail__close" type="button" aria-label={text.menuCloseDetails} onClick={() => setSelected(null)}>×</button>
            <MenuPhoto item={selected} locale={locale} large />
            <div className="menu-detail__copy">
              <p className="eyebrow eyebrow--dark">{selected.synthetic ? text.menuSampleNotice : text.menuPage}</p>
              <h2 id="menu-detail-title">{selected.name}</h2>
              <p>{selected.description}</p>
              <p className="menu-detail__price">{formatPrice(selected.priceSatang, locale)}</p>
              <p className="menu-detail__note">{selected.allergenNote ?? text.menuAllergenPending}</p>
              {(selected.soldOut || !selected.available) && <p className="menu-status">{selected.soldOut ? text.menuSoldOut : text.menuUnavailable}</p>}
            </div>
          </article>
        )}
      </dialog>
    </div>
  );
}

function MenuCard({ item, locale, onOpen }: { item: PublicMenuItem; locale: Locale; onOpen: () => void }) {
  const text = copy[locale];
  return (
    <article className={`menu-card${item.soldOut || !item.available ? " menu-card--unavailable" : ""}`}>
      <button className="menu-card__open" type="button" onClick={onOpen} aria-label={`${item.name}, ${formatPrice(item.priceSatang, locale)}. ${text.menuOpenDetails}`}>
        <MenuPhoto item={item} locale={locale} />
        <span className="menu-card__copy">
          <span className="menu-card__name">{item.name}</span>
          <span className="menu-card__description">{item.description}</span>
          <span className="menu-card__bottom">
            <span className="menu-card__price">{formatPrice(item.priceSatang, locale)}</span>
            {(item.soldOut || !item.available) && <span className="menu-status">{item.soldOut ? text.menuSoldOut : text.menuUnavailable}</span>}
          </span>
        </span>
      </button>
    </article>
  );
}

function MenuPhoto({ item, locale, large = false }: { item: PublicMenuItem; locale: Locale; large?: boolean }) {
  const asset = item.imageId ? photos.get(item.imageId) : undefined;
  if (asset) return <ResponsivePhoto asset={asset} locale={locale} imageClassName={large ? "menu-photo__image menu-photo__image--large" : "menu-photo__image"} sizes={large ? "min(90vw, 38rem)" : "(max-width: 680px) 100vw, 45vw"} />;
  if (item.imageId) return <img className={large ? "menu-photo__image menu-photo__image--large" : "menu-photo__image"} src={`/media/assets/${encodeURIComponent(item.imageId)}`} alt={item.name} loading="lazy" />;
  return <span className="menu-photo menu-photo--empty" aria-label={copy[locale].menuNoImage}><span aria-hidden="true">✳</span></span>;
}

function formatPrice(priceSatang: number, locale: Locale) {
  return new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-GB", {
    style: "currency",
    currency: "THB",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(priceSatang / 100);
}
