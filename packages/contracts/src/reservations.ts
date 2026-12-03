import { z } from "zod";
import { CampaignLinkContentIdSchema } from "./campaign-links";
import { ApiLocaleSchema } from "./public";

export const ReservationDiscoverySourceSchema = z.enum([
  "facebook", "instagram", "tiktok", "line", "google-business-profile", "friend", "print", "event", "walk-in", "other",
]);

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T12:00:00+07:00`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid date.");

export const ReservationRequestInputSchema = z.object({
  locale: ApiLocaleSchema,
  businessDate: localDate,
  requestedTimeLocal: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  partySize: z.number().int().min(1).max(30),
  seatingPreference: z.string().min(1).max(80).nullable(),
  guestName: z.string().trim().min(1).max(120),
  contactType: z.enum(["phone", "email"]),
  contactValue: z.string().trim().min(3).max(254),
  specialRequest: z.string().trim().max(500).nullable(),
  campaignContentId: CampaignLinkContentIdSchema.optional(),
  selfReportedSource: ReservationDiscoverySourceSchema.optional(),
  consentNoticeVersion: z.string().min(1).max(80),
  privacyNoticeAccepted: z.literal(true),
}).strict();

export const ReservationReceiptSchema = z.object({
  reference: z.string().min(12).max(40),
  status: z.literal("pending"),
  statusToken: z.string().regex(/^[a-f0-9]{64}$/),
  statusTokenExpiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  synthetic: z.boolean(),
});

export const ReservationStatusSchema = z.object({
  reference: z.string().min(12).max(40),
  locale: ApiLocaleSchema,
  businessDate: localDate,
  requestedTimeLocal: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  partySize: z.number().int().positive(),
  status: z.enum(["pending", "confirmed", "declined", "cancelled", "expired", "arrived", "no_show"]),
  updatedAt: z.string().datetime(),
  synthetic: z.boolean(),
});

export const ReservationStaffSummarySchema = ReservationStatusSchema.extend({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  zoneId: z.string().nullable(),
  zoneNameTh: z.string().nullable(),
  zoneNameEn: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const ReservationStaffRecordSchema = ReservationStaffSummarySchema.extend({
  guestName: z.string().min(1).max(120),
  contactType: z.enum(["phone", "email"]),
  contactValue: z.string().min(3).max(254),
  specialRequest: z.string().max(500).nullable(),
});

export const ProtectedReservationStaffSummarySchema = ReservationStaffSummarySchema.extend({ synthetic: z.literal(false) });
export const ProtectedReservationStaffRecordSchema = ReservationStaffRecordSchema.extend({ synthetic: z.literal(false) });
export const ProtectedReservationZoneOptionSchema = z.object({
  id: z.string().min(1),
  nameTh: z.string().min(1).max(100),
  nameEn: z.string().min(1).max(100),
  synthetic: z.literal(false),
});
export const ProtectedReservationStaffListSchema = z.object({
  synthetic: z.literal(false),
  businessDate: localDate,
  zones: z.array(ProtectedReservationZoneOptionSchema).max(100),
  items: z.array(ProtectedReservationStaffSummarySchema),
});

export const ReservationArrivalOptionsSchema = z.object({
  zoneId: z.string().min(1),
  partySize: z.number().int().positive(),
  tables: z.array(z.object({ id: z.string().min(1), displayId: z.string().min(1), capacity: z.number().int().positive() })).max(500),
  compatiblePairs: z.array(z.object({ firstTableId: z.string().min(1), secondTableId: z.string().min(1) })).max(2000),
  assignedTableIds: z.array(z.string().min(1)).max(10),
});
export const ProtectedReservationArrivalOptionsSchema = ReservationArrivalOptionsSchema.extend({ synthetic: z.literal(false) });

export const ProtectedReservationArrivalInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  tableIds: z.array(z.string().min(1).max(80)).min(1).max(10),
}).strict().superRefine((value, context) => {
  if (new Set(value.tableIds).size !== value.tableIds.length) {
    context.addIssue({ code: "custom", path: ["tableIds"], message: "Choose each table once." });
  }
});

export const ReservationTableAssignmentInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  tableIds: z.array(z.string().min(1).max(80)).min(1).max(10),
}).strict().superRefine((value, context) => {
  if (new Set(value.tableIds).size !== value.tableIds.length) {
    context.addIssue({ code: "custom", path: ["tableIds"], message: "Choose each table once." });
  }
});

export const ReservationTableAssignmentResultSchema = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  tableIds: z.array(z.string().min(1)).max(10),
});

export const ReservationStaffListSchema = z.object({
  businessDate: localDate,
  items: z.array(ReservationStaffSummarySchema),
});

export const ReservationTransitionInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  action: z.enum(["confirm", "decline", "cancel", "expire", "arrived", "no_show"]),
  reasonCode: z.string().trim().regex(/^[a-z0-9_-]{3,80}$/),
  zoneId: z.string().min(1).max(80).nullable(),
  tableIds: z.array(z.string().min(1).max(80)).min(1).max(10).optional(),
}).strict().superRefine((value, context) => {
  if ((value.action === "confirm") !== (value.zoneId !== null)) {
    context.addIssue({ code: "custom", path: ["zoneId"], message: "Choose a seating zone only when confirming." });
  }
  if ((value.action === "arrived") !== (value.tableIds !== undefined)) {
    context.addIssue({ code: "custom", path: ["tableIds"], message: "Choose available tables only when seating an arriving reservation." });
  }
  if (value.tableIds && new Set(value.tableIds).size !== value.tableIds.length) {
    context.addIssue({ code: "custom", path: ["tableIds"], message: "Choose each table once." });
  }
});

export const ReservationMutationSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["pending", "confirmed", "declined", "cancelled", "expired", "arrived", "no_show"]),
  revision: z.number().int().positive(),
  zoneId: z.string().nullable(),
  updatedAt: z.string().datetime(),
  diningSessionId: z.string().uuid().optional(),
  tableCount: z.number().int().positive().max(10).optional(),
});
export const ProtectedReservationArrivalResultSchema = ReservationMutationSchema.extend({ synthetic: z.literal(false) });

export const ReservationPolicySchema = z.object({
  mode: z.literal("synthetic"),
  enabled: z.boolean(),
  timeZone: z.literal("Asia/Bangkok"),
  minLeadMinutes: z.number().int().min(0).max(10080),
  maxAdvanceDays: z.number().int().min(1).max(365),
  minPartySize: z.number().int().min(1).max(30),
  maxPartySize: z.number().int().min(1).max(30),
  defaultDurationMinutes: z.number().int().min(15).max(1440),
  statusTokenTtlHours: z.number().int().min(1).max(2160),
  cancellationDeadlineMinutes: z.number().int().min(0).max(10080).default(120),
  noticeVersion: z.string().min(1).max(80),
}).refine((policy) => policy.maxPartySize >= policy.minPartySize);

export const ReservationPublicConfigurationSchema = z.object({
  policy: z.object({
    enabled: z.boolean(),
    minLeadMinutes: z.number().int().min(0).max(10080),
    maxAdvanceDays: z.number().int().min(1).max(365),
    minPartySize: z.number().int().min(1).max(30),
    maxPartySize: z.number().int().min(1).max(30),
    cancellationDeadlineMinutes: z.number().int().min(0).max(10080).default(120),
    noticeVersion: z.string().min(1).max(80),
  }),
  zones: z.array(z.object({ id: z.string().min(1), nameTh: z.string().min(1), nameEn: z.string().min(1) })),
  serviceWindows: z.array(z.object({
    zoneId: z.string().nullable(), weekday: z.number().int().min(0).max(6),
    startsAtLocal: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    endsAtLocal: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    durationMinutes: z.number().int().positive(),
  })),
  blackouts: z.array(z.object({ businessDate: localDate, zoneId: z.string().nullable() })),
});

export const ReservationZoneSchema = z.object({
  id: z.string().min(1),
  nameTh: z.string().min(1).max(100),
  nameEn: z.string().min(1).max(100),
  capacity: z.number().int().min(1).max(100),
  active: z.boolean(),
  revision: z.number().int().positive(),
  synthetic: z.boolean(),
});

export const ReservationServiceWindowSchema = z.object({
  id: z.string(),
  zoneId: z.string().nullable(),
  weekday: z.number().int().min(0).max(6),
  startsAtLocal: z.string(),
  endsAtLocal: z.string(),
  durationMinutes: z.number().int().positive(),
  active: z.boolean(),
  revision: z.number().int().positive(),
  synthetic: z.boolean(),
});

export const ReservationBlackoutSchema = z.object({
  id: z.string(),
  businessDate: z.string().date(),
  zoneId: z.string().nullable(),
  reasonCode: z.enum(["maintenance", "private_event", "weather", "other"]),
  active: z.boolean(),
  revision: z.number().int().positive(),
  synthetic: z.boolean(),
});

export const ReservationConfigurationSchema = z.object({
  zones: z.array(ReservationZoneSchema),
  serviceWindows: z.array(ReservationServiceWindowSchema),
  blackouts: z.array(ReservationBlackoutSchema),
  policy: ReservationPolicySchema,
  currentPolicyRevision: z.number().int().positive(),
  latestPolicyRevision: z.number().int().positive(),
  latestPolicy: ReservationPolicySchema,
  latestPolicyState: z.enum(["draft", "approved", "published"]),
});

export const ReservationZoneEditInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  nameTh: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  capacity: z.number().int().min(1).max(100),
  active: z.boolean(),
}).strict();

const reservationTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const reservationServiceWindowFields = {
  zoneId: z.string().nullable(),
  weekday: z.number().int().min(0).max(6),
  startsAtLocal: reservationTime,
  endsAtLocal: reservationTime,
  durationMinutes: z.number().int().min(15).max(1440).multipleOf(15),
  active: z.boolean(),
} as const;
const serviceWindowFits = (value: { startsAtLocal: string; endsAtLocal: string; durationMinutes: number }) =>
  value.startsAtLocal < value.endsAtLocal && addMinutes(value.startsAtLocal, value.durationMinutes) <= value.endsAtLocal;
export const ReservationServiceWindowCreateInputSchema = z.object(reservationServiceWindowFields).strict().refine(serviceWindowFits, "The time window must contain its reservation duration.");
export const ReservationServiceWindowEditInputSchema = z.object({
  ...reservationServiceWindowFields,
  expectedRevision: z.number().int().positive(),
}).strict().refine(serviceWindowFits, "The time window must contain its reservation duration.");

export const ReservationBlackoutCreateInputSchema = z.object({
  businessDate: z.string().date(),
  zoneId: z.string().nullable(),
  reasonCode: z.enum(["maintenance", "private_event", "weather", "other"]),
}).strict();

export const ReservationBlackoutEditInputSchema = z.object({ expectedRevision: z.number().int().positive(), active: z.boolean() }).strict();

export const ReservationPolicyEditInputSchema = ReservationPolicySchema.extend({
  expectedRevision: z.number().int().positive(),
}).strict();

export const ReservationSettingsWorkflowInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();

export type ReservationRequestInput = z.infer<typeof ReservationRequestInputSchema>;
export type ReservationReceipt = z.infer<typeof ReservationReceiptSchema>;
export type ReservationStatus = z.infer<typeof ReservationStatusSchema>;
export type ReservationStaffSummary = z.infer<typeof ReservationStaffSummarySchema>;
export type ReservationStaffRecord = z.infer<typeof ReservationStaffRecordSchema>;
export type ReservationArrivalOptions = z.infer<typeof ReservationArrivalOptionsSchema>;
export type ProtectedReservationZoneOption = z.infer<typeof ProtectedReservationZoneOptionSchema>;
export type ReservationPolicy = z.infer<typeof ReservationPolicySchema>;
export type ReservationPublicConfiguration = z.infer<typeof ReservationPublicConfigurationSchema>;
export type ReservationZone = z.infer<typeof ReservationZoneSchema>;
export type ReservationServiceWindow = z.infer<typeof ReservationServiceWindowSchema>;
export type ReservationBlackout = z.infer<typeof ReservationBlackoutSchema>;

function addMinutes(value: string, minutes: number) {
  const total = Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
