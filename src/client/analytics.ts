import type { AnalyticsEventInput } from "../../packages/contracts/src";
import { analyticsEnabled } from "./analytics-enabled";

export function trackPublicEvent(
  eventName: AnalyticsEventInput["eventName"],
  locale: AnalyticsEventInput["locale"],
  routeId: string,
  targetId?: string,
) {
  if (!analyticsEnabled || typeof window === "undefined" || navigator.doNotTrack === "1"
    || ("globalPrivacyControl" in navigator && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true)) return;
  const candidate = new URLSearchParams(window.location.search).get("utm_campaign");
  const campaignId = candidate && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate)
    ? candidate.toLowerCase()
    : undefined;
  const input: AnalyticsEventInput = {
    eventKey: crypto.randomUUID(), eventName, routeId, locale,
    occurredAt: new Date().toISOString(), ...(targetId ? { targetId } : {}), ...(campaignId ? { campaignId } : {}),
  };
  void fetch("/api/v1/events", {
    method: "POST", mode: "same-origin", credentials: "omit", referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), keepalive: true,
  }).catch(() => undefined);
}
