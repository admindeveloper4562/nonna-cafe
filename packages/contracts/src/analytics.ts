import { z } from "zod";
import { ApiLocaleSchema } from "./public";

export const AnalyticsEventNameSchema = z.enum([
  "page_view", "menu_view", "menu_item_interaction", "gallery_interaction",
  "reservation_start", "directions_click", "campaign_link_visit", "qr_code_visit",
]);
export const AnalyticsClientEventNameSchema = z.enum([
  "page_view", "menu_view", "menu_item_interaction", "gallery_interaction",
  "reservation_start", "directions_click",
]);
export const AnalyticsRouteIdSchema = z.string().max(120).regex(/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/);

export const AnalyticsEventInputSchema = z.object({
  eventKey: z.string().uuid(),
  eventName: AnalyticsClientEventNameSchema,
  routeId: AnalyticsRouteIdSchema,
  targetId: z.union([
    z.string().uuid(),
    z.string().regex(/^(?:FB|IG)-\d{1,10}$/),
    z.string().regex(/^item-sample-[a-z0-9-]{1,60}$/),
  ]).optional(),
  locale: ApiLocaleSchema,
  campaignId: z.string().uuid().optional(),
  occurredAt: z.string().datetime({ offset: true }),
}).strict();

export type AnalyticsEventInput = z.infer<typeof AnalyticsEventInputSchema>;
