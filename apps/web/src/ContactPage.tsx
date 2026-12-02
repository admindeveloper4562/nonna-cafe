import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ContactSubmission, ContactTopic, PublicPage } from "../../../packages/contracts/src";
import { ContactTopicSchema } from "../../../packages/contracts/src";
import type { Locale } from "../../../packages/i18n/src";
import { fetchPublicPage } from "../../../src/client/public-api";
import { submitContact } from "../../../src/client/contact-api";

type Copy = {
  title: string; intro: string; notice: string; privacyLink: string; loading: string; unavailable: string;
  name: string; email: string; topic: string; message: string; submit: string; sending: string;
  consent: (revision: number) => string; success: string; reference: string; failure: string; development: string;
  topics: Record<ContactTopic, string>;
};

const copy: Record<Locale, Copy> = {
  th: {
    title: "ติดต่อ NONNA", intro: "ส่งข้อความถึงทีมงานของเรา", notice: "ข้อความจะเข้ากล่องรับเรื่องของผู้ดูแล และไม่มีการส่งอีเมลตอบรับอัตโนมัติ",
    privacyLink: "อ่านนโยบายความเป็นส่วนตัว", loading: "กำลังตรวจสอบนโยบายความเป็นส่วนตัวที่เผยแพร่…",
    unavailable: "ยังส่งข้อความไม่ได้ เพราะยังไม่มีนโยบายความเป็นส่วนตัวที่เผยแพร่ในภาษานี้",
    name: "ชื่อ", email: "อีเมลสำหรับติดต่อกลับ", topic: "หัวข้อ", message: "ข้อความ", submit: "ส่งข้อความ", sending: "กำลังส่ง…",
    consent: (revision) => `ฉันได้อ่านนโยบายความเป็นส่วนตัว revision ${revision} และยินยอมให้ใช้ข้อมูลเพื่อจัดการคำขอติดต่อนี้`,
    success: "รับข้อความแล้ว", reference: "เลขอ้างอิง", failure: "ส่งข้อความไม่ได้ กรุณาตรวจข้อมูลและลองใหม่อีกครั้ง",
    development: "ข้อมูลสังเคราะห์สำหรับทดสอบในเครื่องเท่านั้น",
    topics: { general: "ทั่วไป", reservation: "การจอง", event: "กิจกรรมส่วนตัว", media: "สื่อ", privacy: "ความเป็นส่วนตัว", other: "อื่น ๆ" },
  },
  en: {
    title: "Contact NONNA", intro: "Send a message to our team.", notice: "Messages go to the authorized operations inbox. No automatic email reply is sent.",
    privacyLink: "Read the privacy policy", loading: "Checking the published privacy notice…",
    unavailable: "Message submission is unavailable because no privacy notice is published in this language.",
    name: "Name", email: "Reply email", topic: "Topic", message: "Message", submit: "Send message", sending: "Sending…",
    consent: (revision) => `I have read privacy notice revision ${revision} and agree to use my information to handle this contact request.`,
    success: "Message received", reference: "Reference", failure: "We could not submit the message. Check the details and try again.",
    development: "Synthetic data for local development only.",
    topics: { general: "General", reservation: "Reservation", event: "Private event", media: "Media", privacy: "Privacy", other: "Other" },
  },
};

export function ContactPage({ locale }: { locale: Locale }) {
  const text = copy[locale];
  const [privacyState, setPrivacyState] = useState<{ locale: Locale; page: PublicPage | null } | null>(null);
  const [consentState, setConsentState] = useState<{ locale: Locale; revision: number; accepted: boolean }>({ locale: "th", revision: 0, accepted: false });
  const [receipt, setReceipt] = useState<{ reference: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retryKey = useRef<{ signature: string; key: string } | null>(null);
  const privacyHref = locale === "th" ? "/policies/privacy" : "/en/policies/privacy";
  const privacyLoaded = privacyState?.locale === locale;
  const privacy = privacyState?.locale === locale ? privacyState.page : null;
  const privacyChecked = privacy !== null && consentState.locale === locale
    && consentState.revision === privacy.revision && consentState.accepted;

  useEffect(() => {
    const controller = new AbortController();
    void fetchPublicPage("privacy", locale === "th" ? "th-TH" : "en", controller.signal)
      .then((page) => setPrivacyState({ locale, page }))
      .catch(() => { if (!controller.signal.aborted) setPrivacyState({ locale, page: null }); });
    return () => controller.abort();
  }, [locale]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!privacy || !privacyChecked || busy) return;
    setBusy(true);
    setError("");
    const values = new FormData(event.currentTarget);
    const parsed = ContactTopicSchema.safeParse(values.get("topic"));
    if (!parsed.success) { setError(text.failure); setBusy(false); return; }
    const input: ContactSubmission = {
      locale: locale === "th" ? "th-TH" : "en",
      privacyRevision: privacy.revision,
      privacyNoticeAccepted: true,
      name: String(values.get("name") ?? ""),
      email: String(values.get("email") ?? ""),
      topic: parsed.data,
      message: String(values.get("message") ?? ""),
    };
    const signature = JSON.stringify(input);
    if (!retryKey.current || retryKey.current.signature !== signature) retryKey.current = { signature, key: crypto.randomUUID() };
    try {
      const result = await submitContact(input, retryKey.current.key);
      setReceipt({ reference: result.reference });
    } catch {
      setError(text.failure);
    } finally { setBusy(false); }
  }

  return <section className="feedback-page page-width contact-page" aria-labelledby="contact-title">
    <header className="feedback-heading">
      <p className="eyebrow eyebrow--dark">{text.title}</p>
      <h1 id="contact-title">{text.title}</h1>
      <p>{text.intro}</p>
      <p className="feedback-privacy">{text.notice}</p>
      {privacy?.synthetic && <p className="feedback-synthetic" role="note">{text.development}</p>}
    </header>
    {receipt ? <section className="feedback-receipt" aria-live="polite">
      <h2>{text.success}</h2><p><span>{text.reference}</span> <strong>{receipt.reference}</strong></p>
    </section> : <form className="feedback-form" onSubmit={(event) => void submit(event)}>
      {!privacy && <p className="feedback-privacy" role="status">{privacyLoaded ? text.unavailable : text.loading}</p>}
      {privacy && <p className="feedback-privacy"><a href={privacyHref}>{text.privacyLink}: {privacy.title}</a> · revision {privacy.revision}</p>}
      <label className="feedback-field"><span>{text.name}</span><input name="name" autoComplete="name" maxLength={120} required disabled={!privacy || busy} /></label>
      <label className="feedback-field"><span>{text.email}</span><input name="email" type="email" autoComplete="email" maxLength={254} required disabled={!privacy || busy} /></label>
      <label className="feedback-field"><span>{text.topic}</span><select name="topic" defaultValue="general" required disabled={!privacy || busy}>
        {ContactTopicSchema.options.map((topic) => <option key={topic} value={topic}>{text.topics[topic]}</option>)}
      </select></label>
      <label className="feedback-field"><span>{text.message}</span><textarea name="message" maxLength={3000} rows={6} required disabled={!privacy || busy} /></label>
      <label className="feedback-consent"><input type="checkbox" checked={privacyChecked} onChange={(event) => {
        if (privacy) setConsentState({ locale, revision: privacy.revision, accepted: event.target.checked });
      }} required disabled={!privacy || busy} />
        <span>{privacy ? text.consent(privacy.revision) : text.unavailable}</span></label>
      {error && <p className="reservation-error" role="alert">{error}</p>}
      <button className="reservation-button" type="submit" disabled={!privacy || !privacyChecked || busy}>{busy ? text.sending : text.submit}</button>
    </form>}
  </section>;
}
