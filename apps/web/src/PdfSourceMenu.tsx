import { useMemo, useState } from "react";
import { copy, type Locale } from "../../../packages/i18n/src";
import type { StagingMenuSource, StagingMenuSourceItem } from "../../../src/shared/staging-menu-source";

const reviewCopy = {
  th: {
    notice: "พรีวิวส่วนตัวจากไฟล์ PDF · อ่านอย่างเดียว · รายการและคำแปลอยู่ระหว่างตรวจสอบ ไม่ใช่เมนูเผยแพร่หรือข้อมูลสินค้าพร้อมขาย ไม่รองรับการสั่งอาหารหรือชำระเงิน และยังไม่ยืนยันข้อมูลสารก่อภูมิแพ้",
    pending: "ราคาตรวจสอบอยู่", labelReview: "ชื่อตัวเลือกอยู่ระหว่างตรวจสอบ", variants: "ตัวเลือกตามเอกสาร",
  },
  en: {
    notice: "Private source-PDF review · Read only. Printed labels and translations are under review. Not a published menu or an availability claim. No orders or payments; allergens are not verified.",
    pending: "Price under review", labelReview: "Variant label under review", variants: "Variants as printed",
  },
} as const;

export function pdfMenuLabel(entry: { th: string; en: string }, locale: Locale): string {
  return (locale === "th" ? entry.th : entry.en).trim() || (locale === "th" ? entry.en : entry.th).trim();
}

export function pdfMenuPrice(priceSatang: number | null, underReview: boolean, locale: Locale): string {
  if (underReview || priceSatang === null) return reviewCopy[locale].pending;
  return new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-GB", {
    style: "currency", currency: "THB", minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(priceSatang / 100);
}

export function filterPdfMenu(source: StagingMenuSource, category: string, search: string): StagingMenuSourceItem[] {
  const query = search.trim().toLocaleLowerCase();
  return source.items.filter((item) => (!category || item.category === category)
    && (!query || [item.th, item.en, ...item.variants.map((variant) => variant.label)]
      .some((label) => label.toLocaleLowerCase().includes(query))));
}

export function PdfSourceMenu({ source, locale }: { source: StagingMenuSource; locale: Locale }) {
  const text = copy[locale];
  const review = reviewCopy[locale];
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const items = useMemo(() => filterPdfMenu(source, category, search), [source, category, search]);
  return <div className="menu-page">
    <header className="menu-intro page-width">
      <p className="eyebrow eyebrow--dark">{text.menuPage}</p><h1>{text.menuTitle}</h1>
      <p className="menu-sample-notice" role="note">{review.notice}</p>
    </header>
    <section className="menu-browser" aria-label={text.menuPage}>
      <div className="menu-toolbar">
        <nav className="menu-category-nav" aria-label={locale === "th" ? "หมวดหมู่เมนู" : "Menu categories"}>
          <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>{text.menuAllCategories}</button>
          {source.categories.map((entry) => <button key={entry.id} type="button" aria-pressed={category === entry.id}
            onClick={() => setCategory(entry.id)}>{pdfMenuLabel(entry, locale)}</button>)}
        </nav>
        <div className="menu-search"><label htmlFor="menu-search">{text.menuSearchLabel}</label>
          <input id="menu-search" type="search" placeholder={text.menuSearchPlaceholder} value={search}
            onChange={(event) => setSearch(event.target.value)} autoComplete="off" />
        </div>
      </div>
      <div className="menu-results page-width">
        {!items.length && <div className="menu-state"><h2>{text.menuEmptyTitle}</h2><p>{text.menuEmptyBody}</p></div>}
        {source.categories.map((entry, index) => {
          const group = items.filter((item) => item.category === entry.id);
          if (!group.length) return null;
          return <section className="menu-group" key={entry.id} aria-labelledby={`pdf-menu-group-${index}`}>
            <div className="menu-group__heading"><span>{String(index + 1).padStart(2, "0")}</span>
              <h2 id={`pdf-menu-group-${index}`}>{pdfMenuLabel(entry, locale)}</h2><span>{group.length} {text.menuCount}</span>
            </div>
            <div className="menu-grid">{group.map((item) => <article className="menu-card" key={item.id}>
              <div className="menu-card__copy">
                <h3 className="menu-card__name">{pdfMenuLabel(item, locale)}</h3>
                <p className={item.priceUnderReview || item.priceSatang === null ? "menu-card__price menu-card__price--pending" : "menu-card__price"}>{pdfMenuPrice(item.priceSatang, item.priceUnderReview, locale)}</p>
                {item.variants.length > 0 && <details><summary>{review.variants} ({item.variants.length})</summary>
                  <ul>{item.variants.map((variant, variantIndex) => <li key={variantIndex}>
                    <span>{variant.label}</span> · <span className={variant.priceSatang === null ? undefined : "menu-variant__price"}>{pdfMenuPrice(variant.priceSatang, false, locale)}</span>
                    {variant.labelUnderReview && <small> · {review.labelReview}</small>}
                  </li>)}</ul>
                </details>}
              </div>
            </article>)}</div>
          </section>;
        })}
      </div>
    </section>
  </div>;
}
