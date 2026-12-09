import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CampaignLinkContentIdSchema, ReservationDiscoverySourceSchema, type PublicPage, type ReservationPublicConfiguration, type ReservationReceipt, type ReservationStatus } from "../../../packages/contracts/src";
import { copy, type Locale } from "../../../packages/i18n/src";
import { reservationCopy } from "../../../packages/i18n/src/reservation-catalogs";
import { ReservationApiError, cancelReservation, fetchPublicReservationConfiguration, fetchReservationStatus, submitReservation } from "../../../src/client/reservation-api";
import { fetchPublicPage } from "../../../src/client/public-api";

type ReservationCopy = (typeof reservationCopy)[Locale];

export function ReservationPage({ locale }: { locale: Locale }) {
  const text = reservationCopy[locale];
  const [receipt, setReceipt] = useState<ReservationReceipt | null>(null);
  const [status, setStatus] = useState<ReservationStatus | null>(null);
  const [token, setToken] = useState("");
  const [authorizedToken, setAuthorizedToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [formError, setFormError] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancellationError, setCancellationError] = useState(false);
  const [configuration, setConfiguration] = useState<ReservationPublicConfiguration | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<PublicPage | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => bangkokDate(0));
  const [selectedZone, setSelectedZone] = useState("");
  const submitting = useRef(false);
  const statusOperation = useRef(0);
  const contactHref = locale === "en" ? "/en/contact" : "/contact";
  const retryKey = useRef<{ signature: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    const apiLocale = locale === "th" ? "th-TH" : "en";
    void Promise.all([
      fetchPublicReservationConfiguration().catch(() => null),
      fetchPublicPage("privacy", apiLocale).catch(() => null),
    ]).then(([policy, notice]) => {
      if (active) { setConfiguration(policy); setPrivacyNotice(notice); setSettingsLoading(false); }
    });
    return () => { active = false; };
  }, [locale]);

  const timeOptions = useMemo(() => configuration
    ? availableReservationTimes(configuration, selectedDate, selectedZone, new Date()) : [],
  [configuration, selectedDate, selectedZone]);
  const privacyAvailable = Boolean(privacyNotice && privacyNotice.locale === (locale === "th" ? "th-TH" : "en") && !privacyNotice.synthetic && privacyNotice.blocks.length);
  const maximumDate = configuration ? bangkokDate(configuration.policy.maxAdvanceDays) : bangkokDate(365);
  const canCancel = Boolean(status && ["pending", "confirmed"].includes(status.status)
    && authorizedToken === token.trim() && configuration && isBeforeCancellationDeadline(status, configuration, new Date()));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setFormError(false);
    if (!configuration?.policy.enabled || !configuration.zones.length || !configuration.serviceWindows.length || !privacyAvailable) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    if (values.get("privacyNoticeAccepted") !== "on") {
      setFormError(true);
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
      consentNoticeVersion: configuration.policy.noticeVersion,
      privacyNoticeAccepted: true as const,
    };
    const signature = JSON.stringify(input);
    if (!retryKey.current || retryKey.current.signature !== signature) retryKey.current = { signature, key: crypto.randomUUID() };
    submitting.current = true;
    setBusy(true);
    try {
      const result = await submitReservation(input, retryKey.current.key);
      setReceipt(result);
      statusOperation.current += 1;
      setChecking(false);
      setCancelling(false);
      setToken(result.statusToken);
      setStatus(null);
      setAuthorizedToken("");
    } catch (error) {
      setFormError(true);
      if (error instanceof ReservationApiError && error.status === 422) form.reportValidity();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function checkStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const operation = ++statusOperation.current;
    const requestedToken = token.trim();
    setChecking(true);
    setStatusError(false);
    setStatus(null);
    setAuthorizedToken("");
    try {
      const result = await fetchReservationStatus(requestedToken);
      if (operation !== statusOperation.current) return;
      setStatus(result);
      setAuthorizedToken(requestedToken);
    } catch {
      if (operation === statusOperation.current) setStatusError(true);
    } finally {
      if (operation === statusOperation.current) setChecking(false);
    }
  }

  async function cancelCurrentReservation() {
    if (!canCancel || !window.confirm(text.reservationCancelConfirm)) return;
    const operation = ++statusOperation.current;
    setCancelling(true);
    setCancellationError(false);
    try {
      const result = await cancelReservation(authorizedToken);
      if (operation === statusOperation.current) setStatus(result);
    } catch { if (operation === statusOperation.current) setCancellationError(true); }
    finally { if (operation === statusOperation.current) setCancelling(false); }
  }

  const stateLabel = status ? reservationStateLabel(status.status, text) : "";
  return (
    <article className="reservation-page page-width">
      <div className="reservation-page__intro">
        <p className="eyebrow eyebrow--dark">{text.reservationKicker} · NONNA</p>
        <h1>{copy[locale].reservationsPage}</h1>
        <p>{text.reservationIntro}</p>
        {import.meta.env.DEV && <p className="reservation-page__development" role="note">{text.reservationDevelopmentNotice}</p>}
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
              {receipt.synthetic && <p className="reservation-page__development">{text.reservationDevStatus}</p>}
              <button className="reservation-text-button" type="button" onClick={() => {
                setReceipt(null); setStatus(null); setFormError(false); setCopied(false); retryKey.current = null;
              }}>{text.reservationAnother}</button>
            </div>
          ) : configuration && privacyAvailable && configuration.policy.enabled
            && configuration.zones.length > 0 && configuration.serviceWindows.length > 0 ? (
            <form className="reservation-form" onSubmit={submit}>
              <div className="reservation-form__pair">
                <label>{text.reservationDate}<input name="businessDate" type="date" min={bangkokDate(0)} max={maximumDate} value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} required /></label>
                <label>{text.reservationTime}<select name="requestedTimeLocal" defaultValue="" required disabled={!timeOptions.length}>
                  <option value="">{timeOptions.length ? text.reservationTime : text.reservationTimeUnavailable}</option>
                  {timeOptions.map((time) => <option key={time} value={time}>{time}</option>)}
                </select></label>
              </div>
              <div className="reservation-form__pair">
                <label>{text.reservationParty}<select name="partySize" defaultValue={String(configuration.policy.minPartySize)}>
                  {Array.from({ length: configuration.policy.maxPartySize - configuration.policy.minPartySize + 1 }, (_, index) => configuration.policy.minPartySize + index)
                    .map((count) => <option key={count} value={count}>{count}</option>)}
                </select></label>
                <label>{text.reservationPreference}<select name="seatingPreference" value={selectedZone} onChange={(event) => setSelectedZone(event.target.value)}>
                  <option value="">{text.reservationNoPreference}</option>
                  {configuration.zones.map((zone) => <option key={zone.id} value={zone.id}>{locale === "th" ? zone.nameTh : zone.nameEn}</option>)}
                </select></label>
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
              <p className="reservation-form__notice"><a href={locale === "en" ? "/en/policies/privacy" : "/policies/privacy"}>{privacyNotice?.title}</a></p>
              <label className="reservation-form__consent"><input name="privacyNoticeAccepted" type="checkbox" required /><span>{text.reservationConsent}</span></label>
              {formError && <p className="reservation-error" role="alert">{text.reservationSubmitError} <a href={contactHref}>{copy[locale].contactPage}</a></p>}
              <button className="reservation-button" type="submit" disabled={busy || !timeOptions.length}>{busy ? text.reservationSubmitting : text.reservationSubmit}</button>
            </form>
          ) : (
            <div className="reservation-unavailable" role="status">
              <p>{settingsLoading ? text.reservationLoading : privacyAvailable ? text.reservationSettingsUnavailable : text.reservationPrivacyUnavailable}</p>
              <a href={locale === "en" ? "/en/policies/privacy" : "/policies/privacy"}>{text.reservationPrivacyLink}</a>
              {" · "}<a href={contactHref}>{copy[locale].contactPage}</a>
            </div>
          )}
        </section>

        <section className="reservation-panel reservation-panel--lookup" aria-labelledby="reservation-status-title">
          <p className="eyebrow eyebrow--dark">02 / NONNA</p>
          <h2 id="reservation-status-title">{text.reservationLookupTitle}</h2>
          <form className="reservation-form" onSubmit={checkStatus}>
            <label htmlFor="reservation-status-token">{text.reservationLookupLabel}</label>
            <input id="reservation-status-token" value={token} onChange={(event) => { statusOperation.current += 1; setChecking(false); setCancelling(false); setStatusError(false); setToken(event.target.value); setStatus(null); setAuthorizedToken(""); setCancellationError(false); }} disabled={cancelling} minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" autoComplete="off" required />
            <button className="reservation-button reservation-button--quiet" type="submit" disabled={checking || cancelling || token.length !== 64}>{checking ? text.reservationChecking : text.reservationLookup}</button>
          </form>
          {statusError && <p className="reservation-error" role="alert">{text.reservationStatusError} <a href={contactHref}>{copy[locale].contactPage}</a></p>}
          {status && <div className="reservation-status-result" role="status" aria-live="polite">
            <p className="reservation-status-result__state">{stateLabel}</p>
            <p>{formatDate(status.businessDate, locale)} · {status.requestedTimeLocal} · {status.partySize}</p>
            <p>{text.reservationReference}: <strong>{status.reference}</strong></p>
            {status.synthetic && <p className="reservation-page__development">{text.reservationDevStatus}</p>}
            {canCancel && <button className="reservation-button reservation-button--quiet" type="button" onClick={() => void cancelCurrentReservation()} disabled={cancelling}>
              {cancelling ? text.reservationSubmitting : text.reservationCancel}
            </button>}
            {status && ["pending", "confirmed"].includes(status.status) && configuration
              && !isBeforeCancellationDeadline(status, configuration, new Date())
              && <p>{text.reservationCancelDeadlinePassed}</p>}
            {cancellationError && <p className="reservation-error" role="alert">{text.reservationCancelError}</p>}
          </div>}
        </section>
      </div>
    </article>
  );
}

function bangkokDate(daysAhead: number) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function availableReservationTimes(configuration: ReservationPublicConfiguration, businessDate: string, zoneId: string, now: Date) {
  const weekday = new Date(`${businessDate}T12:00:00+07:00`).getUTCDay();
  const minimumStart = now.getTime() + configuration.policy.minLeadMinutes * 60000;
  const maximumStart = now.getTime() + configuration.policy.maxAdvanceDays * 86400000;
  const times = new Set<string>();
  for (const window of configuration.serviceWindows) {
    if (window.weekday !== weekday || (zoneId && window.zoneId && window.zoneId !== zoneId)) continue;
    const blocked = configuration.blackouts.some((blackout) => blackout.businessDate === businessDate
      && (blackout.zoneId === null || (zoneId ? blackout.zoneId === zoneId : blackout.zoneId === window.zoneId)));
    if (blocked) continue;
    const [startHours, startMinutes] = window.startsAtLocal.split(":").map(Number);
    const [endHours, endMinutes] = window.endsAtLocal.split(":").map(Number);
    const start = startHours * 60 + startMinutes;
    const end = endHours * 60 + endMinutes;
    for (let minutes = start; minutes + window.durationMinutes <= end; minutes += 15) {
      const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const startAt = Date.parse(`${businessDate}T${time}:00+07:00`);
      if (startAt >= minimumStart && startAt <= maximumStart) times.add(time);
    }
  }
  return [...times].sort();
}

function isBeforeCancellationDeadline(status: ReservationStatus, configuration: ReservationPublicConfiguration, now: Date) {
  const startAt = Date.parse(`${status.businessDate}T${status.requestedTimeLocal}:00+07:00`);
  return Number.isFinite(startAt) && now.getTime() <= startAt - configuration.policy.cancellationDeadlineMinutes * 60000;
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
