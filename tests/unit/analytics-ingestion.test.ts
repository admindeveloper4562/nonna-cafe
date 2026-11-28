import { describe, expect, it } from "vitest";
import { AnalyticsEventInputSchema } from "../../packages/contracts/src";
import { analyticsApi } from "../../src/modules/analytics";

const event = {
  eventKey: "845c6fc0-7ac5-47a7-8b1d-e0b442f11433",
  eventName: "page_view",
  routeId: "/menu",
  locale: "th-TH",
  occurredAt: "2026-11-28T08:00:00.000Z",
};

describe("first-party analytics input", () => {
  it("accepts bounded, allowlisted public event data", () => {
    expect(AnalyticsEventInputSchema.safeParse(event).success).toBe(true);
    expect(AnalyticsEventInputSchema.safeParse({ ...event, eventName: "voucher_redeemed" }).success).toBe(false);
  });

  it("rejects queries and personal fields instead of retaining them", () => {
    expect(AnalyticsEventInputSchema.safeParse({ ...event, routeId: "/menu?email=guest@example.com" }).success).toBe(false);
    expect(AnalyticsEventInputSchema.safeParse({ ...event, eventName: "menu_item_interaction", targetId: "6681234567" }).success).toBe(false);
    expect(AnalyticsEventInputSchema.safeParse({ ...event, eventName: "menu_item_interaction", targetId: "item-sample-recommended" }).success).toBe(true);
    expect(AnalyticsEventInputSchema.safeParse({ ...event, email: "guest@example.com" }).success).toBe(false);
    expect(AnalyticsEventInputSchema.safeParse({ ...event, referrer: "https://example.test/?phone=123" }).success).toBe(false);
  });

  it("returns the disabled response without reading or persisting a request body", async () => {
    const response = await analyticsApi.request("/events", {
      method: "POST", headers: { "content-type": "application/json" }, body: "not-json",
    }, { ANALYTICS_ENABLED: "false" } as Env);
    expect(response.status).toBe(204);
  });

  it("honors the browser global privacy signal before requiring storage", async () => {
    const response = await analyticsApi.request("/events", {
      method: "POST", headers: { "content-type": "application/json", "sec-gpc": "1" }, body: "not-json",
    }, { ANALYTICS_ENABLED: "true" } as Env);
    expect(response.status).toBe(204);
  });
});
