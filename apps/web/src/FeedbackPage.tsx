import { useEffect, useRef, useState, type FormEvent } from "react";
import { copy, type Locale } from "../../../packages/i18n/src";
import { feedbackCopy } from "../../../packages/i18n/src/feedback-catalogs";
import type { PublicPage } from "../../../packages/contracts/src";
import { fetchPublicPage } from "../../../src/client/public-api";
import { submitFeedback } from "../../../src/client/feedback-api";
import type { FeedbackReceipt } from "../../../packages/contracts/src";

export function FeedbackPage({ locale }: { locale: Locale }) {
  const text = feedbackCopy[locale];
  const key = useRef(crypto.randomUUID());
  const [privacyState, setPrivacyState] = useState<{ locale: Locale; page: PublicPage | null } | null>(null);
  const [consentState, setConsentState] = useState<{ locale: Locale; revision: number; accepted: boolean } | null>(null);
  const [receipt, setReceipt] = useState<FeedbackReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [overall, setOverall] = useState("5");
  const [food, setFood] = useState("");
  const [service, setService] = useState("");
  const [atmosphere, setAtmosphere] = useState("");
  const [comment, setComment] = useState("");
  const privacyLoaded = privacyState?.locale === locale;
  const privacy = privacyState?.locale === locale ? privacyState.page : null;
  const privacyHref = locale === "th" ? "/policies/privacy" : "/en/policies/privacy";
  const consent = Boolean(privacy && consentState?.locale === locale
    && consentState.revision === privacy.revision && consentState.accepted);

  useEffect(() => {
    const controller = new AbortController();
    void fetchPublicPage("privacy", locale === "th" ? "th-TH" : "en", controller.signal)
      .then((page) => setPrivacyState({ locale, page }))
      .catch(() => { if (!controller.signal.aborted) setPrivacyState({ locale, page: null }); });
    return () => controller.abort();
  }, [locale]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!privacy || !consent || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await submitFeedback({
        locale: locale === "th" ? "th-TH" : "en",
        overallRating: Number(overall),
        foodRating: food ? Number(food) : null,
        serviceRating: service ? Number(service) : null,
        atmosphereRating: atmosphere ? Number(atmosphere) : null,
        comment: comment.trim() || null,
        noticeVersion: String(privacy.revision),
        privacyNoticeAccepted: true,
      }, key.current);
      setReceipt(result);
    } catch {
      setError(text.feedbackError);
    } finally {
      setBusy(false);
    }
  }

  const ratingOptions = Array.from({ length: 5 }, (_, index) => index + 1);
  function ratingSelect(label: string, value: string, setValue: (next: string) => void, required = false) {
    return <label className="feedback-field"><span>{label}</span><select value={value} onChange={(event) => setValue(event.target.value)} required={required} disabled={!privacy || busy}>
      {!required && <option value="">{locale === "th" ? "ข้ามได้" : "Skip"}</option>}
      {ratingOptions.map((rating) => <option key={rating} value={rating}>{text.feedbackRatingOption.replace("{rating}", String(rating))}</option>)}
    </select></label>;
  }

  return <section className="feedback-page page-width" aria-labelledby="feedback-title">
    <header className="feedback-heading">
      <p className="eyebrow eyebrow--dark">{copy[locale].feedbackPage}</p>
      <h1 id="feedback-title">{text.feedbackTitle}</h1>
      <p>{text.feedbackIntro}</p>
      {(import.meta.env.DEV || privacy?.synthetic) && <p className="feedback-synthetic" role="note">{text.feedbackDevelopmentNotice}</p>}
    </header>
    {receipt ? <section className="feedback-receipt" aria-live="polite" aria-labelledby="feedback-received">
      <p className="eyebrow eyebrow--dark">{text.feedbackReceived}</p>
      <h2 id="feedback-received">{text.feedbackReceived}</h2>
      <p><span>{text.feedbackReference}</span><strong>{receipt.reference}</strong></p>
      <p>{text.feedbackIntro}</p>
    </section> : <form className="feedback-form" onSubmit={(event) => void submit(event)}>
      <div className="feedback-rating-grid">
        {ratingSelect(text.feedbackOverall, overall, setOverall, true)}
        {ratingSelect(text.feedbackFood, food, setFood)}
        {ratingSelect(text.feedbackService, service, setService)}
        {ratingSelect(text.feedbackAtmosphere, atmosphere, setAtmosphere)}
      </div>
      <label className="feedback-field"><span>{text.feedbackComment}</span><textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={5} placeholder={text.feedbackCommentPlaceholder} disabled={!privacy || busy} /></label>
      <p className="feedback-privacy">{text.feedbackNotice}</p>
      {!privacy && <p className="feedback-privacy" role="status">{privacyLoaded ? text.feedbackPrivacyUnavailable : text.feedbackPrivacyLoading}</p>}
      {privacy && <p className="feedback-privacy"><a href={privacyHref}>{text.feedbackPrivacyLink}</a> · revision {privacy.revision}</p>}
      <label className="feedback-consent"><input type="checkbox" checked={consent} onChange={(event) => {
        if (privacy) setConsentState({ locale, revision: privacy.revision, accepted: event.target.checked });
      }} required disabled={!privacy || busy} /><span>{privacy
        ? text.feedbackConsent.replace("{revision}", String(privacy.revision))
        : text.feedbackPrivacyUnavailable}</span></label>
      {error && <p className="reservation-error" role="alert">{error}</p>}
      <button className="reservation-button" type="submit" disabled={busy || !privacy || !consent}>{busy ? text.feedbackSubmitting : text.feedbackSubmit}</button>
    </form>}
  </section>;
}
