import { useEffect, useRef, useState, type FormEvent } from "react";
import { copy, type Locale } from "../../../packages/i18n/src";
import { feedbackCopy } from "../../../packages/i18n/src/feedback-catalogs";
import type { PublicPage } from "../../../packages/contracts/src";
import { fetchPublicPage } from "../../../src/client/public-api";
import { FeedbackApiError, fetchFeedbackAvailability, submitFeedback } from "../../../src/client/feedback-api";
import type { FeedbackAvailability, FeedbackReceipt } from "../../../packages/contracts/src";

export function FeedbackPage({ locale }: { locale: Locale }) {
  const text = feedbackCopy[locale];
  const retryKey = useRef<{ signature: string; key: string } | null>(null);
  const submitting = useRef(false);
  const [availability, setAvailability] = useState<{ locale: Locale; result: FeedbackAvailability; page: PublicPage | null } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [consentState, setConsentState] = useState<{ locale: Locale; revision: number; accepted: boolean } | null>(null);
  const [receipt, setReceipt] = useState<FeedbackReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [overall, setOverall] = useState("");
  const [food, setFood] = useState("");
  const [service, setService] = useState("");
  const [atmosphere, setAtmosphere] = useState("");
  const [comment, setComment] = useState("");
  const current = availability?.locale === locale ? availability : null;
  const privacy = current?.page ?? null;
  const intakeAvailable = current?.result.state === "ready" && privacy !== null;
  const privacyHref = locale === "th" ? "/policies/privacy" : "/en/policies/privacy";
  const consent = Boolean(privacy && consentState?.locale === locale
    && consentState.revision === privacy.revision && consentState.accepted);

  useEffect(() => {
    const controller = new AbortController();
    const apiLocale = locale === "th" ? "th-TH" : "en";
    async function load() {
      try {
        const result = await fetchFeedbackAvailability(apiLocale, controller.signal);
        if (controller.signal.aborted) return;
        if (result.state !== "ready") { setAvailability({ locale, result, page: null }); return; }
        const page = await fetchPublicPage("privacy", apiLocale, controller.signal);
        if (controller.signal.aborted) return;
        if (String(page.revision) !== result.noticeVersion || page.synthetic !== result.synthetic) {
          setAvailability({ locale, result: { state: "unconfigured" }, page: null }); return;
        }
        setAvailability({ locale, result, page });
      } catch { if (!controller.signal.aborted) setAvailability({ locale, result: { state: "unconfigured" }, page: null }); }
    }
    void load();
    return () => controller.abort();
  }, [locale, refresh]);

  function refreshAvailability() {
    setAvailability(null);
    setConsentState(null);
    setRefresh((value) => value + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!intakeAvailable || !privacy || !consent || !overall || submitting.current) return;
    const input = {
        locale: locale === "th" ? "th-TH" as const : "en" as const,
        overallRating: Number(overall),
        foodRating: food ? Number(food) : null,
        serviceRating: service ? Number(service) : null,
        atmosphereRating: atmosphere ? Number(atmosphere) : null,
        comment: comment.trim() || null,
        noticeVersion: String(privacy.revision),
        privacyNoticeAccepted: true as const,
    };
    const signature = JSON.stringify(input);
    if (!retryKey.current || retryKey.current.signature !== signature) retryKey.current = { signature, key: crypto.randomUUID() };
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await submitFeedback(input, retryKey.current.key);
      setReceipt(result);
    } catch (failure) {
      setError(text.feedbackError);
      if (failure instanceof FeedbackApiError && (failure.status === 409 || failure.status === 503)) refreshAvailability();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const ratingOptions = Array.from({ length: 5 }, (_, index) => index + 1);
  function ratingSelect(label: string, value: string, setValue: (next: string) => void, required = false) {
    return <label className="feedback-field"><span>{label}</span><select value={value} onChange={(event) => setValue(event.target.value)} required={required} disabled={!privacy || busy}>
      <option value="">{required ? (locale === "th" ? "เลือกคะแนน" : "Choose a rating") : (locale === "th" ? "ข้ามได้" : "Skip")}</option>
      {ratingOptions.map((rating) => <option key={rating} value={rating}>{text.feedbackRatingOption.replace("{rating}", String(rating))}</option>)}
    </select></label>;
  }

  return <section className="feedback-page page-width" aria-labelledby="feedback-title">
    <header className="feedback-heading">
      <p className="eyebrow eyebrow--dark">{copy[locale].feedbackPage}</p>
      <h1 id="feedback-title">{text.feedbackTitle}</h1>
      <p>{text.feedbackIntro}</p>
      {(privacy?.synthetic || receipt?.synthetic) && <p className="feedback-synthetic" role="note">{text.feedbackDevelopmentNotice}</p>}
    </header>
    {receipt ? <section className="feedback-receipt" aria-live="polite" aria-labelledby="feedback-received">
      <p className="eyebrow eyebrow--dark">{text.feedbackReceived}</p>
      <h2 id="feedback-received">{text.feedbackReceived}</h2>
      <p><span>{text.feedbackReference}</span><strong>{receipt.reference}</strong></p>
      <p>{text.feedbackIntro}</p>
    </section> : !intakeAvailable ? <div>
      <p role="status">{!current ? text.feedbackPrivacyLoading : current.result.state === "disabled" ? text.feedbackIntakeUnavailable : text.feedbackPrerequisitesUnavailable}</p>
      {error && <p className="reservation-error" role="alert">{error}</p>}
      {current && <button className="reservation-button" type="button" onClick={refreshAvailability}>{text.feedbackRetryAvailability}</button>}
    </div> : <form className="feedback-form" onSubmit={(event) => void submit(event)}>
      <div className="feedback-rating-grid">
        {ratingSelect(text.feedbackOverall, overall, setOverall, true)}
        {ratingSelect(text.feedbackFood, food, setFood)}
        {ratingSelect(text.feedbackService, service, setService)}
        {ratingSelect(text.feedbackAtmosphere, atmosphere, setAtmosphere)}
      </div>
      <label className="feedback-field"><span>{text.feedbackComment}</span><textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={5} placeholder={text.feedbackCommentPlaceholder} disabled={!privacy || busy} /></label>
      <p className="feedback-privacy">{text.feedbackNotice}</p>
      {privacy && <p className="feedback-privacy"><a href={privacyHref}>{text.feedbackPrivacyLink}</a> · revision {privacy.revision}</p>}
      <label className="feedback-consent"><input type="checkbox" checked={consent} onChange={(event) => {
        if (privacy) setConsentState({ locale, revision: privacy.revision, accepted: event.target.checked });
      }} required disabled={!privacy || busy} /><span>{privacy
        ? text.feedbackConsent.replace("{revision}", String(privacy.revision))
        : text.feedbackPrivacyUnavailable}</span></label>
      {error && <p className="reservation-error" role="alert">{error}</p>}
      <button className="reservation-button" type="submit" disabled={busy || !privacy || !consent || !overall}>{busy ? text.feedbackSubmitting : text.feedbackSubmit}</button>
    </form>}
  </section>;
}
