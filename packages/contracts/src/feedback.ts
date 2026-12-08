import { z } from "zod";

const hasDisallowedControl = (value: string) => Array.from(value).some((character) => {
  const code = character.charCodeAt(0);
  return code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127;
});

export const FeedbackSubmissionSchema = z.object({
  locale: z.enum(["th-TH", "en"]),
  overallRating: z.number().int().min(1).max(5),
  foodRating: z.number().int().min(1).max(5).nullable(),
  serviceRating: z.number().int().min(1).max(5).nullable(),
  atmosphereRating: z.number().int().min(1).max(5).nullable(),
  comment: z.string().trim().max(1000).nullable().refine((value) => value === null || !hasDisallowedControl(value), "Remove control characters."),
  noticeVersion: z.string().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/),
  privacyNoticeAccepted: z.literal(true),
}).strict();

export const FeedbackAvailabilitySchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("disabled") }),
  z.object({ state: z.literal("unconfigured") }),
  z.object({ state: z.literal("ready"), noticeVersion: z.string().regex(/^[1-9]\d*$/), synthetic: z.boolean() }),
]);
export type FeedbackAvailability = z.infer<typeof FeedbackAvailabilitySchema>;

export const FeedbackReceiptSchema = z.object({
  reference: z.string().regex(/^FB-[A-Z0-9]{8}$/),
  createdAt: z.string().datetime(),
  synthetic: z.boolean(),
});

export const AdminFeedbackEntrySchema = z.object({
  id: z.string().uuid(),
  reference: z.string().regex(/^FB-[A-Z0-9]{8}$/),
  locale: z.enum(["th-TH", "en"]),
  overallRating: z.number().int().min(1).max(5),
  foodRating: z.number().int().min(1).max(5).nullable(),
  serviceRating: z.number().int().min(1).max(5).nullable(),
  atmosphereRating: z.number().int().min(1).max(5).nullable(),
  comment: z.string().nullable(),
  moderationState: z.enum(["pending", "reviewed", "spam", "archived"]),
  revision: z.number().int().positive(),
  synthetic: z.boolean(),
  createdAt: z.string().datetime(),
});

export const AdminFeedbackListSchema = z.object({ entries: z.array(AdminFeedbackEntrySchema), total: z.number().int().nonnegative() });

export const AdminFeedbackSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  synthetic: z.number().int().nonnegative(),
  averageOverall: z.number().min(0).max(5).nullable(),
  averageFood: z.number().min(0).max(5).nullable(),
  averageService: z.number().min(0).max(5).nullable(),
  averageAtmosphere: z.number().min(0).max(5).nullable(),
  byRating: z.array(z.object({ rating: z.number().int().min(1).max(5), count: z.number().int().nonnegative() })),
  window: z.object({ from: z.string().date().nullable(), to: z.string().date().nullable() }),
});

export const FeedbackModerationInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  state: z.enum(["reviewed", "spam", "archived"]),
}).strict();

export const NotificationProcessInputSchema = z.object({
  limit: z.number().int().min(1).max(20).default(10),
  syntheticOutcome: z.enum(["delivered", "transient_failure"]).default("delivered"),
}).strict();

export const NotificationProcessResultSchema = z.object({ processed: z.number().int().nonnegative(), delivered: z.number().int().nonnegative(), retry: z.number().int().nonnegative(), failed: z.number().int().nonnegative(), synthetic: z.literal(true) });

export const NotificationRetryInputSchema = z.object({ expectedAttempts: z.number().int().min(1).max(4) }).strict();

export const NotificationQueueSchema = z.object({
  totals: z.object({ pending: z.number().int().nonnegative(), retry: z.number().int().nonnegative(), sending: z.number().int().nonnegative(), failed: z.number().int().nonnegative(), delivered: z.number().int().nonnegative(), emailPending: z.number().int().nonnegative(), emailRetry: z.number().int().nonnegative(), providerAccepted: z.number().int().nonnegative() }),
  items: z.array(z.object({ id: z.string().uuid(), reference: z.string(), eventType: z.string(), channel: z.enum(["synthetic", "email"]), state: z.enum(["pending", "sending", "retry", "failed", "delivered", "accepted"]), attempts: z.number().int().nonnegative(), errorCode: z.string().nullable(), updatedAt: z.string().datetime(), nextAttemptAt: z.string().datetime().nullable(), leaseUntil: z.string().datetime().nullable(), providerRequestId: z.string().nullable() })),
  emailDeliveryEnabled: z.boolean(),
  synthetic: z.literal(true),
});

export const ReservationEmailSubmissionResultSchema = z.object({
  id: z.string().uuid(), state: z.literal("accepted"), providerRequestId: z.string().nullable(), providerAccepted: z.literal(true),
});

export type FeedbackSubmission = z.infer<typeof FeedbackSubmissionSchema>;
export type FeedbackReceipt = z.infer<typeof FeedbackReceiptSchema>;
export type AdminFeedbackEntry = z.infer<typeof AdminFeedbackEntrySchema>;
export type AdminFeedbackSummary = z.infer<typeof AdminFeedbackSummarySchema>;
