import { z } from "zod";

const secureUrl = z.string().trim().url().max(500).refine((value) => value.startsWith("https://"), "Use an HTTPS link.").nullable();
const localTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable();

export const ServiceItemPolicySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("unconfigured") }).strict(),
  z.object({ mode: z.literal("included") }).strict(),
  z.object({ mode: z.literal("menu_item"), menuItemId: z.string().trim().min(1).max(128) }).strict(),
]).default({ mode: "unconfigured" });

export const PaymentPolicySchema = z.object({
  acceptedMethods: z.array(z.enum(["cash", "bank_transfer"])).max(2).refine((methods) => new Set(methods).size === methods.length).default([]),
  officialQrMediaAssetId: z.string().trim().min(1).max(128).nullable().default(null),
  vatRatePercent: z.number().min(0).max(100).nullable().default(null),
}).strict().default({ acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null });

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
  paymentPolicy: PaymentPolicySchema,
  emailNotificationsEnabled: z.boolean(),
  lineNotificationsEnabled: z.boolean(),
  privacyContact: z.string().trim().min(1).max(254).nullable(),
  privacyNoticeUrl: secureUrl,
  icePolicy: ServiceItemPolicySchema,
  takeawayPackagingPolicy: ServiceItemPolicySchema,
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
  orderingDeviceLimit: RestaurantSettingsSchema.shape.orderingDeviceLimit.removeDefault().optional(),
  reservationRequestsEnabled: RestaurantSettingsSchema.shape.reservationRequestsEnabled.optional(),
  paymentPolicy: RestaurantSettingsSchema.shape.paymentPolicy.removeDefault().optional(),
  emailNotificationsEnabled: RestaurantSettingsSchema.shape.emailNotificationsEnabled.optional(),
  lineNotificationsEnabled: RestaurantSettingsSchema.shape.lineNotificationsEnabled.optional(),
  privacyContact: RestaurantSettingsSchema.shape.privacyContact.optional(),
  privacyNoticeUrl: RestaurantSettingsSchema.shape.privacyNoticeUrl.optional(),
  icePolicy: RestaurantSettingsSchema.shape.icePolicy.removeDefault().optional(),
  takeawayPackagingPolicy: RestaurantSettingsSchema.shape.takeawayPackagingPolicy.removeDefault().optional(),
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

export const QrOrderingSuspensionSchema = z.object({
  suspended: z.boolean(),
  revision: z.number().int().nonnegative(),
}).strict();

export const QrOrderingSuspensionValueSchema = QrOrderingSuspensionSchema.pick({ suspended: true });

export const QrOrderingSuspensionInputSchema = z.object({
  suspended: z.boolean(),
  expectedRevision: z.number().int().nonnegative(),
}).strict();

export const PublicRestaurantSettingsSchema = z.object({ revision: z.number().int().positive(), locale: z.enum(["th", "en"]), displayName: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(), address: z.string().nullable(), directionsUrl: secureUrl, openingHours: RestaurantSettingsSchema.shape.openingHours, socialLinks: RestaurantSettingsSchema.shape.socialLinks, icePolicy: ServiceItemPolicySchema, takeawayPackagingPolicy: ServiceItemPolicySchema, synthetic: z.literal(true) });

const PreparationStationNameSchema = z.string().trim().min(1).max(100).nullable();

export const PreparationStationsSettingsSchema = z.object({
  stations: z.array(z.object({
    key: z.enum(["food", "beverage"]),
    displayNameTh: PreparationStationNameSchema,
    displayNameEn: PreparationStationNameSchema,
  }).strict()).length(2).superRefine((stations, context) => {
    if (stations[0]?.key !== "food" || stations[1]?.key !== "beverage") {
      context.addIssue({ code: "custom", message: "Provide one food station and one beverage station in order.", path: [] });
    }
  }),
}).strict();

export const PreparationStationsDraftInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  settings: PreparationStationsSettingsSchema,
}).strict();

export const AdminPreparationStationsSchema = z.object({
  current: z.object({ revision: z.number().int().positive(), settings: PreparationStationsSettingsSchema }).nullable(),
  latest: z.object({ revision: z.number().int().positive(), state: z.enum(["draft", "approved", "published", "archived"]), settings: PreparationStationsSettingsSchema }).nullable(),
  latestRevision: z.number().int().nonnegative(),
});

export const PreparationStationsVerificationResultSchema = z.object({
  revision: z.number().int().positive(),
  status: z.literal("verified"),
  verifiedAt: z.string().datetime(),
}).strict();

export const RestaurantSettingsVerificationResultSchema = z.object({
  revision: z.number().int().positive(),
  status: z.literal("verified"),
  verifiedAt: z.string().datetime(),
}).strict();

export const ConfigurationReadinessStatusSchema = z.enum(["missing", "configured", "invalid", "verified", "approved"]);

const ConfigurationReadinessCategorySchema = z.object({
  status: ConfigurationReadinessStatusSchema,
  revision: z.number().int().positive().nullable(),
  lastVerifiedAt: z.string().datetime().nullable(),
}).strict();

export const EffectiveConfigurationReadinessSchema = z.object({
  schemaVersion: z.literal("0.2.0"),
  environment: z.enum(["synthetic", "staging", "production"]),
  categories: z.object({
    governance: ConfigurationReadinessCategorySchema,
    "business-identity": ConfigurationReadinessCategorySchema,
    "privacy-lifecycle": ConfigurationReadinessCategorySchema,
    "brand-media-website": ConfigurationReadinessCategorySchema,
    "identity-security-access": ConfigurationReadinessCategorySchema,
    "employees-permissions": ConfigurationReadinessCategorySchema,
    "reservations-events": ConfigurationReadinessCategorySchema,
    "zones-tables-dining": ConfigurationReadinessCategorySchema,
    "qr-orders-service": ConfigurationReadinessCategorySchema,
    "preparation-delivery-cleaning": ConfigurationReadinessCategorySchema,
    "billing-settlement-evidence": ConfigurationReadinessCategorySchema,
    "dashboards-ipad-cms": ConfigurationReadinessCategorySchema,
    "marketing-bi": ConfigurationReadinessCategorySchema,
    "infrastructure-integrations": ConfigurationReadinessCategorySchema,
    "backup-continuity-handover": ConfigurationReadinessCategorySchema,
  }).strict(),
}).strict();

export const AdminConfigurationReadinessSchema = z.object({
  configuration: EffectiveConfigurationReadinessSchema,
  providers: z.array(z.object({
    provider: z.enum(["resend", "line"]),
    status: z.enum(["not_integrated", "connected", "verification_unavailable"]),
    setupUrl: z.string().url().max(500),
  }).strict()).length(2),
}).strict();

export type RestaurantSettings = z.infer<typeof RestaurantSettingsSchema>;
export type ServiceItemPolicy = z.infer<typeof ServiceItemPolicySchema>;
export type PaymentPolicy = z.infer<typeof PaymentPolicySchema>;
export type AdminRestaurantSettings = z.infer<typeof AdminRestaurantSettingsSchema>;
export type AdminSettingsPatchInput = z.infer<typeof AdminSettingsPatchInputSchema>;
export type PublicRestaurantSettings = z.infer<typeof PublicRestaurantSettingsSchema>;
export type PreparationStationsSettings = z.infer<typeof PreparationStationsSettingsSchema>;
export type AdminPreparationStations = z.infer<typeof AdminPreparationStationsSchema>;
export type AdminConfigurationReadiness = z.infer<typeof AdminConfigurationReadinessSchema>;
export type QrOrderingSuspension = z.infer<typeof QrOrderingSuspensionSchema>;
export type QrOrderingSuspensionInput = z.infer<typeof QrOrderingSuspensionInputSchema>;
