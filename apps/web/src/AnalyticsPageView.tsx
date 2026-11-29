import { useEffect, useRef } from "react";
import { trackPublicEvent } from "../../../src/client/analytics";

export function AnalyticsPageView({
  locale, routeId, locationKey, menu, reservation,
}: { locale: "th-TH" | "en"; routeId: string; locationKey: string; menu: boolean; reservation: boolean }) {
  const previousLocation = useRef<string | null>(null);
  useEffect(() => {
    if (previousLocation.current === locationKey) return;
    previousLocation.current = locationKey;
    trackPublicEvent("page_view", locale, routeId);
    if (menu) trackPublicEvent("menu_view", locale, routeId);
    if (reservation) trackPublicEvent("reservation_start", locale, routeId);
  }, [locale, locationKey, menu, reservation, routeId]);
  return null;
}
