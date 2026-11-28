import { useEffect, useState } from "react";
import { PublicPromotionsSchema } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import "./promotions-page.css";

type Offer = ReturnType<typeof PublicPromotionsSchema.parse>["items"][number];

export function PromotionsPage({ locale }: { locale: Locale }) {
  const text = copy[locale];
  const [offers, setOffers] = useState<Offer[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    const apiLocale = locale === "th" ? "th-TH" : "en";
    void fetch(`/api/v1/public/promotions?locale=${apiLocale}`, { credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Offer data is unavailable.");
        return PublicPromotionsSchema.parse(await response.json());
      })
      .then((result) => { setOffers(result.items); setState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [locale]);

  const date = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en", { dateStyle: "medium", timeZone: "Asia/Bangkok" });
  return <section className="promotions-page page-width" aria-labelledby="promotions-title">
    <p className="eyebrow eyebrow--dark">NONNA · {text.promotionsPage}</p>
    <h1 id="promotions-title">{text.promotionsPage}</h1>
    <p className="status-page__lead">{text.promotionsIntro}</p>
    {state === "loading" && <p role="status">{text.promotionsLoading}</p>}
    {state === "error" && <p role="alert">{text.promotionsError}</p>}
    {state === "ready" && !offers.length && <p className="promotions-empty">{text.promotionsEmpty}</p>}
    {offers.length > 0 && <div className="promotions-list">{offers.map((offer) => <article className="promotion-card" key={offer.slug}>
      {offer.synthetic && <p className="promotion-card__synthetic" role="note">{text.promotionsSynthetic}</p>}
      <p className="eyebrow eyebrow--dark">{offer.slug}</p>
      <h2>{offer.title}</h2>
      {offer.description && <p>{offer.description}</p>}
      <div className="promotion-card__terms"><b>{locale === "th" ? "ข้อกำหนด" : "Terms"}</b><p>{offer.offerTerms}</p></div>
      <p className="promotion-card__dates">{text.promotionsValid}: <time dateTime={offer.startAt}>{date.format(new Date(offer.startAt))}</time> – <time dateTime={offer.endAt}>{date.format(new Date(offer.endAt))}</time> · {locale === "th" ? "เวลาเอเชีย/กรุงเทพฯ" : "Asia/Bangkok time"}</p>
    </article>)}</div>}
  </section>;
}
