import { z } from "zod";

const secureUrl = z.string().trim().url().max(500).refine((value) => value.startsWith("https://"), "Use an HTTPS link.").nullable();
const localTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable();

export const RestaurantSettingsSchema = z.object({
  displayNameTh: z.string().trim().min(1).max(120).nullable(),
  displayNameEn: z.string().trim().min(1).max(120).nullable(),
  phone: z.string().trim().min(7).max(32).nullable(),
  email: z.string().trim().email().max(254).nullable(),
  addressTh: z.string().trim().min(1).max(500).nullable(),
  addressEn: z.string().trim().min(1).max(500).nullable(),
  directionsUrl: secureUrl,
  openingHours: z.array(z.object({
    weekday: z.number().int().min(0).max(6),
    status: z.enum(["unknown", "closed", "open"]),
    opensAt: localTime,
    closesAt: localTime,
  }).strict()).length(7).superRefine((days, context) => {
    if (new Set(days.map((day) => day.weekday)).size !== 7 || days.some((day, index) => day.weekday !== index)) {
      context.addIssue({ code: "custom", message: "Provide one ordered entry for each weekday.", path: [] });
    }
    for (const [index, day] of days.entries()) {
      if (day.status === "open" && (!day.opensAt || !day.closesAt || day.closesAt <= day.opensAt)) {
        context.addIssue({ code: "custom", message: "Open days need valid opening and closing times.", path: [index] });
      }
      if (day.status !== "open" && (day.opensAt || day.closesAt)) {
        context.addIssue({ code: "custom", message: "Times are only valid for an open day.", path: [index] });
      }
    }
  }),
  socialLinks: z.object({ facebook: secureUrl, instagram: secureUrl, tiktok: secureUrl, line: secureUrl }).strict(),
  enabledLanguages: z.array(z.enum(["th", "en"])).min(1).max(2).refine((values) => new Set(values).size === values.length && values.includes("th")),
  orderingDeviceLimit: z.number().int().min(1).max(100).default(20),
  reservationRequestsEnabled: z.boolean(),
  emailNotificationsEnabled: z.boolean(),
  lineNotificationsEnabled: z.boolean(),
  privacyContact: z.string().trim().min(1).max(254).nullable(),
  privacyNoticeUrl: secureUrl,
}).strict();

export const RestaurantSettingsDraftInputSchema = z.object({
  expectedRevision: z.number().int().min(0),
  settings: RestaurantSettingsSchema,
}).strict();

export const AdminSettingsPatchInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  displayNameTh: RestaurantSettingsSchema.shape.displayNameTh.optional(),
  displayNameEn: RestaurantSettingsSchema.shape.displayNameEn.optional(),
  phone: RestaurantSettingsSchema.shape.phone.optional(),
  email: RestaurantSettingsSchema.shape.email.optional(),
  addressTh: RestaurantSettingsSchema.shape.addressTh.optional(),
  addressEn: RestaurantSettingsSchema.shape.addressEn.optional(),
  directionsUrl: RestaurantSettingsSchema.shape.directionsUrl.optional(),
  openingHours: RestaurantSettingsSchema.shape.openingHours.optional(),
  socialLinks: RestaurantSettingsSchema.shape.socialLinks.optional(),
  enabledLanguages: RestaurantSettingsSchema.shape.enabledLanguages.optional(),
  orderingDeviceLimit: RestaurantSettingsSchema.shape.orderingDeviceLimit.optional(),
  reservationRequestsEnabled: RestaurantSettingsSchema.shape.reservationRequestsEnabled.optional(),
  emailNotificationsEnabled: RestaurantSettingsSchema.shape.emailNotificationsEnabled.optional(),
  lineNotificationsEnabled: RestaurantSettingsSchema.shape.lineNotificationsEnabled.optional(),
  privacyContact: RestaurantSettingsSchema.shape.privacyContact.optional(),
  privacyNoticeUrl: RestaurantSettingsSchema.shape.privacyNoticeUrl.optional(),
}).strict().superRefine((value, context) => {
  if (Object.keys(value).length === 1) context.addIssue({ code: "custom", message: "Provide at least one setting to update." });
});

export const RestaurantSettingsWorkflowInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();

export const AdminRestaurantSettingsSchema = z.object({
  current: z.object({ revision: z.number().int().positive(), settings: RestaurantSettingsSchema }).nullable(),
  latest: z.object({ revision: z.number().int().positive(), state: z.enum(["draft", "approved", "published", "archived"]), settings: RestaurantSettingsSchema }).nullable(),
  latestRevision: z.number().int().nonnegative(),
  redacted: z.boolean().optional(),
});

export const AdminSettingsPatchResultSchema = z.object({
  revision: z.number().int().positive(),
  state: z.literal("draft"),
  effectiveRevision: z.number().int().positive().nullable(),
  effectiveFlags: z.object({ reservationRequestsEnabled: z.boolean() }).strict(),
});

export const PublicRestaurantSettingsSchema = z.object({ revision: z.number().int().positive(), locale: z.enum(["th", "en"]), displayName: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(), address: z.string().nullable(), directionsUrl: secureUrl, openingHours: RestaurantSettingsSchema.shape.openingHours, socialLinks: RestaurantSettingsSchema.shape.socialLinks, synthetic: z.literal(true) });

export type RestaurantSettings = z.infer<typeof RestaurantSettingsSchema>;
export type AdminRestaurantSettings = z.infer<typeof AdminRestaurantSettingsSchema>;
export type AdminSettingsPatchInput = z.infer<typeof AdminSettingsPatchInputSchema>;
export type PublicRestaurantSettings = z.infer<typeof PublicRestaurantSettingsSchema>;
