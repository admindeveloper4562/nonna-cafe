import { useRef, useState, type FormEvent } from "react";
import { CampaignLinkContentIdSchema, ReservationDiscoverySourceSchema, type ReservationReceipt, type ReservationStatus } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { reservationCopy } from "../../../packages/i18n/src/reservation-catalogs";
import { ReservationApiError, fetchReservationStatus, submitReservation } from "../../../src/client/reservation-api";

const noticeVersion = "synthetic-development-v2";
type ReservationCopy = (typeof reservationCopy)[Locale];

export function ReservationPage({ locale }: { locale: Locale }) {
  const text = reservationCopy[locale];
  const [receipt, setReceipt] = useState<ReservationReceipt | null>(null);
  const [status, setStatus] = useState<ReservationStatus | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [formError, setFormError] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [copied, setCopied] = useState(false);
  const retryKey = useRef<{ signature: string; key: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(false);
    setBusy(true);
    const values = new FormData(event.currentTarget);
    if (values.get("privacyNoticeAccepted") !== "on") {
      setFormError(true);
      setBusy(false);
      return;
    }
    const reportedSourceValue = String(values.get("selfReportedSource") || "");
    const reportedSource = reportedSourceValue ? ReservationDiscoverySourceSchema.safeParse(reportedSourceValue) : null;
    const input = {
      locale: locale === "th" ? "th-TH" as const : "en" as const,
      businessDate: String(values.get("businessDate")),
      requestedTimeLocal: String(values.get("requestedTimeLocal")),
      partySize: Number(values.get("partySize")),
      seatingPreference: String(values.get("seatingPreference") || "") || null,
      guestName: String(values.get("guestName")),
      contactType: String(values.get("contactType")) as "phone" | "email",
      contactValue: String(values.get("contactValue")),
      specialRequest: String(values.get("specialRequest") || "") || null,
      campaignContentId: directCampaignContentId(),
      selfReportedSource: reportedSource?.success ? reportedSource.data : undefined,
      consentNoticeVersion: noticeVersion,
      privacyNoticeAccepted: true as const,
    };
    const signature = JSON.stringify(input);
    if (!retryKey.current || retryKey.current.signature !== signature) retryKey.current = { signature, key: crypto.randomUUID() };
    try {
      const result = await submitReservation(input, retryKey.current.key);
      setReceipt(result);
      setToken(result.statusToken);
      setStatus(null);
    } catch (error) {
      setFormError(true);
      if (error instanceof ReservationApiError && error.status === 422) event.currentTarget.reportValidity();
    } finally {
      setBusy(false);
    }
  }

  async function checkStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecking(true);
    setStatusError(false);
    setStatus(null);
    try {
      setStatus(await fetchReservationStatus(token.trim()));
    } catch {
      setStatusError(true);
    } finally {
      setChecking(false);
    }
  }

  const stateLabel = status ? reservationStateLabel(status.status, text) : "";
  return (
    <article className="reservation-page page-width">
      <div className="reservation-page__intro">
        <p className="eyebrow eyebrow--dark">{text.reservationKicker} · NONNA</p>
        <h1>{copy[locale].reservationsPage}</h1>
        <p>{text.reservationIntro}</p>
        <p className="reservation-page__development" role="note">{text.reservationDevelopmentNotice}</p>
      </div>

      <div className="reservation-page__grid">
        <section className="reservation-panel" aria-labelledby="reservation-form-title">
          <h2 id="reservation-form-title">{receipt ? text.reservationRequestReceived : text.reservationFormTitle}</h2>
          {receipt ? (
            <div className="reservation-receipt" role="status" aria-live="polite">
              <p className="reservation-receipt__state">{text.reservationPending}</p>
              <p>{text.reservationAwaiting}</p>
              <dl>
                <div><dt>{text.reservationReference}</dt><dd>{receipt.reference}</dd></div>
                <div><dt>{text.reservationStatusToken}</dt><dd><code>{receipt.statusToken}</code></dd></div>
              </dl>
              <div className="reservation-actions">
                <button className="reservation-button reservation-button--quiet" type="button" onClick={() => {
                  void navigator.clipboard?.writeText(receipt.statusToken).then(() => setCopied(true)).catch(() => setCopied(false));
                }}>{copied ? text.reservationCopied : text.reservationCopyToken}</button>
                <button className="reservation-button" type="button" onClick={() => document.getElementById("reservation-status-token")?.focus()}>{text.reservationLookup}</button>
              </div>
              <p className="reservation-page__development">{text.reservationDevStatus}</p>
              <button className="reservation-text-button" type="button" onClick={() => {
                setReceipt(null); setStatus(null); setFormError(false); setCopied(false); retryKey.current = null;
              }}>{text.reservationAnother}</button>
            </div>
          ) : (
            <form className="reservation-form" onSubmit={submit}>
              <div className="reservation-form__pair">
                <label>{text.reservationDate}<input name="businessDate" type="date" min={defaultReservationDate()} defaultValue={defaultReservationDate()} required /></label>
                <label>{text.reservationTime}<input name="requestedTimeLocal" type="time" min="10:00" max="17:00" step="900" defaultValue="11:00" required /></label>
              </div>
              <div className="reservation-form__pair">
                <label>{text.reservationParty}<select name="partySize" defaultValue="2">{[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
                <label>{text.reservationPreference}<select name="seatingPreference" defaultValue=""><option value="">{text.reservationNoPreference}</option><option value="zone-test-a">{text.reservationZoneA}</option><option value="zone-test-b">{text.reservationZoneB}</option></select></label>
              </div>
              <label>{text.reservationSource}<select name="selfReportedSource" defaultValue=""><option value="">{text.reservationNoPreference}</option>
                <option value="facebook">{text.reservationSourceFacebook}</option><option value="instagram">{text.reservationSourceInstagram}</option>
                <option value="tiktok">{text.reservationSourceTiktok}</option><option value="line">{text.reservationSourceLine}</option>
                <option value="google-business-profile">{text.reservationSourceGoogle}</option><option value="friend">{text.reservationSourceFriend}</option>
                <option value="print">{text.reservationSourcePrint}</option><option value="event">{text.reservationSourceEvent}</option>
                <option value="walk-in">{text.reservationSourceWalkIn}</option><option value="other">{text.reservationSourceOther}</option></select></label>
              <label>{text.reservationGuest}<input name="guestName" autoComplete="name" maxLength={120} required /></label>
              <div className="reservation-form__pair">
                <label>{text.reservationContactType}<select name="contactType" defaultValue="phone"><option value="phone">{text.reservationPhone}</option><option value="email">{text.reservationEmail}</option></select></label>
                <label>{text.reservationContactValue}<input name="contactValue" autoComplete="email" inputMode="email" maxLength={254} required /></label>
              </div>
              <label>{text.reservationSpecialRequest}<textarea name="specialRequest" rows={3} maxLength={500} /></label>
              <p className="reservation-form__notice">{text.reservationNotice}</p>
              <label className="reservation-form__consent"><input name="privacyNoticeAccepted" type="checkbox" required /><span>{text.reservationConsent}</span></label>
              {formError && <p className="reservation-error" role="alert">{text.reservationSubmitError}</p>}
              <button className="reservation-button" type="submit" disabled={busy}>{busy ? text.reservationSubmitting : text.reservationSubmit}</button>
            </form>
          )}
        </section>

        <section className="reservation-panel reservation-panel--lookup" aria-labelledby="reservation-status-title">
          <p className="eyebrow eyebrow--dark">02 / NONNA</p>
          <h2 id="reservation-status-title">{text.reservationLookupTitle}</h2>
          <form className="reservation-form" onSubmit={checkStatus}>
            <label htmlFor="reservation-status-token">{text.reservationLookupLabel}</label>
            <input id="reservation-status-token" value={token} onChange={(event) => setToken(event.target.value)} minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" autoComplete="off" required />
            <button className="reservation-button reservation-button--quiet" type="submit" disabled={checking || token.length !== 64}>{checking ? text.reservationChecking : text.reservationLookup}</button>
          </form>
          {statusError && <p className="reservation-error" role="alert">{text.reservationStatusError}</p>}
          {status && <div className="reservation-status-result" role="status" aria-live="polite">
            <p className="reservation-status-result__state">{stateLabel}</p>
            <p>{formatDate(status.businessDate, locale)} · {status.requestedTimeLocal} · {status.partySize}</p>
            <p>{text.reservationReference}: <strong>{status.reference}</strong></p>
            <p className="reservation-page__development">{text.reservationDevStatus}</p>
          </div>}
        </section>
      </div>
    </article>
  );
}

function defaultReservationDate() {
  const date = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function directCampaignContentId() {
  const values = new URLSearchParams(window.location.search).getAll("utm_content");
  return values.length === 1 && CampaignLinkContentIdSchema.safeParse(values[0]).success ? values[0] : undefined;
}

function formatDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en", { dateStyle: "long", timeZone: "Asia/Bangkok" }).format(new Date(`${value}T12:00:00+07:00`));
}

function reservationStateLabel(state: ReservationStatus["status"], text: ReservationCopy) {
  const labels: Record<ReservationStatus["status"], string> = {
    pending: text.reservationPending,
    confirmed: text.reservationConfirmed,
    declined: text.reservationDeclined,
    cancelled: text.reservationCancelled,
    expired: text.reservationExpired,
    arrived: text.reservationArrived,
    no_show: text.reservationNoShow,
  };
  return labels[state];
}
