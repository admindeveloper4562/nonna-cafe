import { useRef, useState, type FormEvent } from "react";
import { copy, type Locale } from "../../../packages/i18n/src";
import { feedbackCopy } from "../../../packages/i18n/src/feedback-catalogs";
import { submitFeedback } from "../../../src/client/feedback-api";
import type { FeedbackReceipt } from "../../../packages/contracts/src";

export function FeedbackPage({ locale }: { locale: Locale }) {
  const text = feedbackCopy[locale];
  const key = useRef(crypto.randomUUID());
  const [receipt, setReceipt] = useState<FeedbackReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [overall, setOverall] = useState("5");
  const [food, setFood] = useState("");
  const [service, setService] = useState("");
  const [atmosphere, setAtmosphere] = useState("");
  const [comment, setComment] = useState("");
  const [consent, setConsent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent) return;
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
        noticeVersion: "synthetic-feedback-v1",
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
    return <label className="feedback-field"><span>{label}</span><select value={value} onChange={(event) => setValue(event.target.value)} required={required}>
      {!required && <option value="">{locale === "th" ? "ข้ามได้" : "Skip"}</option>}
      {ratingOptions.map((rating) => <option key={rating} value={rating}>{text.feedbackRatingOption.replace("{rating}", String(rating))}</option>)}
    </select></label>;
  }

  return <section className="feedback-page page-width" aria-labelledby="feedback-title">
    <header className="feedback-heading">
      <p className="eyebrow eyebrow--dark">{copy[locale].feedbackPage}</p>
      <h1 id="feedback-title">{text.feedbackTitle}</h1>
      <p>{text.feedbackIntro}</p>
      <p className="feedback-synthetic">{text.feedbackDevelopmentNotice}</p>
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
      <label className="feedback-field"><span>{text.feedbackComment}</span><textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={5} placeholder={text.feedbackCommentPlaceholder} /></label>
      <p className="feedback-privacy">{text.feedbackNotice}</p>
      <label className="feedback-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>{text.feedbackConsent}</span></label>
      {error && <p className="reservation-error" role="alert">{error}</p>}
      <button className="reservation-button" type="submit" disabled={busy || !consent}>{busy ? text.feedbackSubmitting : text.feedbackSubmit}</button>
    </form>}
  </section>;
}
