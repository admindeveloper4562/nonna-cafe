import { z } from "zod";

const secureUrl = z.string().trim().url().max(500).refine((value) => value.startsWith("https://"), "Use an HTTPS link.").nullable();
const localTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable();
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}, "Use a real calendar date.");
const BusinessDateOverrideSchema = z.object({
  date: calendarDate,
  status: z.enum(["unknown", "closed", "open"]),
  opensAt: localTime,
  closesAt: localTime,
}).strict();
const BusinessDateOverridesSchema = z.array(BusinessDateOverrideSchema).max(366).superRefine((overrides, context) => {
  const dates = overrides.map((override) => override.date);
  if (new Set(dates).size !== dates.length) context.addIssue({ code: "custom", message: "Only one hours override is allowed per date." });
  for (const [index, override] of overrides.entries()) {
    if (override.status === "unknown") context.addIssue({ code: "custom", message: "Choose whether the date is closed or open for special hours.", path: [index, "status"] });
    if (override.status === "open" && (!override.opensAt || !override.closesAt || override.closesAt <= override.opensAt)) {
      context.addIssue({ code: "custom", message: "Open date overrides need valid opening and closing times.", path: [index] });
    }
    if (override.status === "closed" && (override.opensAt || override.closesAt)) {
      context.addIssue({ code: "custom", message: "Closed date overrides cannot include opening times.", path: [index] });
    }
  }
}).default([]);

export const ServiceItemPolicySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("unconfigured") }).strict(),
  z.object({ mode: z.literal("included") }).strict(),
  z.object({ mode: z.literal("menu_item"), menuItemId: z.string().trim().min(1).max(128) }).strict(),
]).default({ mode: "unconfigured" });

export const PaymentDestinationSchema = z.object({
  bankName: z.string().trim().min(1).max(120).nullable().default(null),
  accountHolderName: z.string().trim().min(1).max(120).nullable().default(null),
  accountNumber: z.string().trim().min(4).max(34).regex(/^[0-9 -]+$/).nullable().default(null),
  promptPayIdentifier: z.string().trim().min(8).max(24).regex(/^[0-9+ -]+$/).nullable().default(null),
  instructionsTh: z.string().trim().max(500).nullable().default(null),
  instructionsEn: z.string().trim().max(500).nullable().default(null),
}).strict().default({ bankName: null, accountHolderName: null, accountNumber: null, promptPayIdentifier: null, instructionsTh: null, instructionsEn: null });

export const TaxConfigurationSchema = z.object({
  registrationStatus: z.enum(["unconfigured", "registered", "not_registered"]).default("unconfigured"),
  treatment: z.enum(["unconfigured", "vat_inclusive", "vat_exclusive", "not_applicable"]).default("unconfigured"),
  registeredNameTh: z.string().trim().min(1).max(160).nullable().default(null),
  registeredNameEn: z.string().trim().min(1).max(160).nullable().default(null),
  registeredAddressTh: z.string().trim().min(1).max(500).nullable().default(null),
  registeredAddressEn: z.string().trim().min(1).max(500).nullable().default(null),
  taxpayerId: z.string().trim().min(1).max(32).regex(/^[0-9 -]+$/).nullable().default(null),
  branchCode: z.string().trim().min(1).max(10).regex(/^[0-9A-Z-]+$/).nullable().default(null),
  taxInvoiceIssuance: z.literal(false).default(false),
}).strict().default({ registrationStatus: "unconfigured", treatment: "unconfigured", registeredNameTh: null, registeredNameEn: null,
  registeredAddressTh: null, registeredAddressEn: null, taxpayerId: null, branchCode: null, taxInvoiceIssuance: false });

export const ReceiptConfigurationSchema = z.object({
  displayNameTh: z.string().trim().min(1).max(160).nullable().default(null),
  displayNameEn: z.string().trim().min(1).max(160).nullable().default(null),
  addressTh: z.string().trim().min(1).max(500).nullable().default(null),
  addressEn: z.string().trim().min(1).max(500).nullable().default(null),
  paperWidthMm: z.union([z.literal(58), z.literal(80)]).nullable().default(null),
  printerModel: z.string().trim().min(1).max(120).nullable().default(null),
  manualFallbackEnabled: z.boolean().nullable().default(null),
  manualFallbackInstructionsTh: z.string().trim().max(500).nullable().default(null),
  manualFallbackInstructionsEn: z.string().trim().max(500).nullable().default(null),
  numberFormat: z.literal("REC-YYYYMMDD-XXXX").default("REC-YYYYMMDD-XXXX"),
}).strict().default({ displayNameTh: null, displayNameEn: null, addressTh: null, addressEn: null,
  paperWidthMm: null, printerModel: null, manualFallbackEnabled: null, manualFallbackInstructionsTh: null,
  manualFallbackInstructionsEn: null, numberFormat: "REC-YYYYMMDD-XXXX" });

export const PaymentPolicySchema = z.object({
  acceptedMethods: z.array(z.enum(["cash", "bank_transfer", "promptpay"])).max(3).refine((methods) => new Set(methods).size === methods.length).default([]),
  officialQrMediaAssetId: z.string().trim().min(1).max(128).nullable().default(null),
  vatRatePercent: z.number().min(0).max(100).nullable().default(null),
  destination: PaymentDestinationSchema,
  tax: TaxConfigurationSchema,
  receipt: ReceiptConfigurationSchema,
}).strict().default({ acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null,
  destination: { bankName: null, accountHolderName: null, accountNumber: null, promptPayIdentifier: null, instructionsTh: null, instructionsEn: null },
  tax: { registrationStatus: "unconfigured", treatment: "unconfigured", registeredNameTh: null, registeredNameEn: null,
    registeredAddressTh: null, registeredAddressEn: null, taxpayerId: null, branchCode: null, taxInvoiceIssuance: false },
  receipt: { displayNameTh: null, displayNameEn: null, addressTh: null, addressEn: null, paperWidthMm: null,
    printerModel: null, manualFallbackEnabled: null, manualFallbackInstructionsTh: null, manualFallbackInstructionsEn: null,
    numberFormat: "REC-YYYYMMDD-XXXX" } });

export const RestaurantSettingsSchema = z.object({
  displayNameTh: z.string().trim().min(1).max(120).nullable(),
  displayNameEn: z.string().trim().min(1).max(120).nullable(),
  phone: z.string().trim().min(7).max(32).nullable(),
  email: z.string().trim().email().max(254).nullable(),
  addressTh: z.string().trim().min(1).max(500).nullable(),
  addressEn: z.string().trim().min(1).max(500).nullable(),
  directionsUrl: secureUrl,
  parkingInstructionsTh: z.string().trim().min(1).max(500).nullable().default(null),
  parkingInstructionsEn: z.string().trim().min(1).max(500).nullable().default(null),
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
  dateOverrides: BusinessDateOverridesSchema,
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
  parkingInstructionsTh: RestaurantSettingsSchema.shape.parkingInstructionsTh.removeDefault().optional(),
  parkingInstructionsEn: RestaurantSettingsSchema.shape.parkingInstructionsEn.removeDefault().optional(),
  openingHours: RestaurantSettingsSchema.shape.openingHours.optional(),
  dateOverrides: RestaurantSettingsSchema.shape.dateOverrides.removeDefault().optional(),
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

export const ProtectedQrOrderingSuspensionSchema = z.object({
  configured: z.boolean(),
  suspended: z.boolean().nullable(),
  revision: z.number().int().nonnegative(),
}).strict().refine((value) => value.configured === (value.suspended !== null), {
  message: "Configured QR ordering safety must have an explicit suspension state.",
});

export const QrOrderingSuspensionValueSchema = QrOrderingSuspensionSchema.pick({ suspended: true });

export const QrOrderingSuspensionInputSchema = z.object({
  suspended: z.boolean(),
  expectedRevision: z.number().int().nonnegative(),
}).strict();

export const EmergencySuspendedModuleSchema = z.enum([
  "reservations", "guest_ordering", "staff_ordering", "billing", "service_day",
]);
export const OperationalEmergencyReasonSchema = z.enum([
  "safety_incident", "provider_unavailable", "operational_capacity", "other",
]);
export const OperationalEmergencyStateSchema = z.object({
  configured: z.boolean(),
  revision: z.number().int().nonnegative(),
  suspendedModules: z.array(EmergencySuspendedModuleSchema).max(5),
  reasonCode: OperationalEmergencyReasonSchema.nullable(),
  updatedAt: z.string().datetime().nullable(),
}).strict().refine((value) => value.configured || (value.revision === 0 && value.suspendedModules.length === 0
  && value.reasonCode === null && value.updatedAt === null
  || value.revision === 0 && value.suspendedModules.length === 1 && value.suspendedModules[0] === "guest_ordering"
    && value.reasonCode === "other" && value.updatedAt !== null), {
  message: "An unconfigured emergency control may retain only a legacy QR suspension.",
}).refine((value) => new Set(value.suspendedModules).size === value.suspendedModules.length, {
  message: "Suspended modules must be unique.",
}).refine((value) => (value.suspendedModules.length > 0) === (value.reasonCode !== null), {
  message: "A reason is required while a module is suspended.",
});
export const OperationalEmergencyInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  suspendedModules: z.array(EmergencySuspendedModuleSchema).max(5),
  reasonCode: OperationalEmergencyReasonSchema.nullable(),
}).strict().refine((value) => new Set(value.suspendedModules).size === value.suspendedModules.length, {
  message: "Suspended modules must be unique.",
}).refine((value) => (value.suspendedModules.length > 0) === (value.reasonCode !== null), {
  message: "A reason is required while a module is suspended.",
});

export const PublicPaymentSettingsSchema = z.object({
  acceptedMethods: z.array(z.enum(["cash", "bank_transfer", "promptpay"])).min(1).max(3),
  bankName: z.string().nullable(),
  accountHolderName: z.string().nullable(),
  bankAccountNumber: z.string().nullable(),
  promptPayIdentifier: z.string().nullable(),
  instructions: z.string().nullable(),
  approvedQrUrl: z.string().startsWith("/media/assets/").max(500).nullable(),
  promptPayLedgerMethod: z.literal("bank_transfer").nullable(),
}).strict();

export const PublicRestaurantSettingsSchema = z.object({
  revision: z.number().int().positive(), locale: z.enum(["th", "en"]), displayName: z.string().nullable(), phone: z.string().nullable(),
  email: z.string().nullable(), address: z.string().nullable(), directionsUrl: secureUrl,
  openingHours: RestaurantSettingsSchema.shape.openingHours, socialLinks: RestaurantSettingsSchema.shape.socialLinks,
  dateOverrides: RestaurantSettingsSchema.shape.dateOverrides.optional(), parkingInstructions: z.string().nullable().optional(),
  icePolicy: ServiceItemPolicySchema, takeawayPackagingPolicy: ServiceItemPolicySchema,
  payment: PublicPaymentSettingsSchema.optional(), synthetic: z.boolean(),
});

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

export const PaymentDestinationVerificationInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  verifiedMethods: z.array(z.enum(["bank_transfer", "promptpay"])).min(1).max(2)
    .refine((methods) => new Set(methods).size === methods.length),
  confirmed: z.literal(true),
}).strict();

export const PaymentDestinationVerificationResultSchema = z.object({
  revision: z.number().int().positive(),
  status: z.literal("verified"),
  verifiedAt: z.string().datetime(),
  verifiedMethods: z.array(z.enum(["bank_transfer", "promptpay"])).min(1).max(2),
}).strict();

export const ConfigurationReadinessStatusSchema = z.enum([
  "missing", "configured", "invalid", "pending_verification", "verified", "approved", "externally_blocked",
]);

const ConfigurationReadinessCategorySchema = z.object({
  status: ConfigurationReadinessStatusSchema,
  revision: z.number().int().positive().nullable(),
  lastVerifiedAt: z.string().datetime().nullable(),
}).strict();

export const EffectiveConfigurationReadinessSchema = z.object({
  schemaVersion: z.literal("0.2.0"),
  environment: z.enum(["synthetic", "test", "staging", "production"]),
  categories: z.object({
    governance: ConfigurationReadinessCategorySchema,
    "business-identity": ConfigurationReadinessCategorySchema,
    "privacy-lifecycle": ConfigurationReadinessCategorySchema,
    "brand-media-website": ConfigurationReadinessCategorySchema,
    "identity-security-access": ConfigurationReadinessCategorySchema,
    "employees-permissions": ConfigurationReadinessCategorySchema,
    "employee-roster": ConfigurationReadinessCategorySchema,
    "role-capabilities": ConfigurationReadinessCategorySchema,
    "staff-ordering-roles": ConfigurationReadinessCategorySchema,
    "fulfillment-roles": ConfigurationReadinessCategorySchema,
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
    adapterStatus: z.enum(["not_installed", "installed"]),
    status: z.enum(["missing", "configured", "pending_verification", "verified", "connected", "externally_blocked"]),
    setupUrl: z.string().url().max(500),
  }).strict()).length(2),
}).strict();

export const WebsiteNavigationPathSchema = z.enum([
  "/our-story", "/menu", "/experiences", "/gallery", "/promotions", "/visit",
  "/events", "/journal", "/contact", "/reservations", "/feedback",
  "/policies/privacy", "/policies/terms",
]);

const WebsiteNavigationLinkSchema = z.object({
  path: WebsiteNavigationPathSchema,
  labelTh: z.string().trim().min(1).max(60),
  labelEn: z.string().trim().min(1).max(60),
  inHeader: z.boolean(),
  inFooter: z.boolean(),
}).strict().refine((link) => link.inHeader || link.inFooter, "Show each link in the header, footer, or both.");

export const WebsiteNavigationSettingsSchema = z.object({
  links: z.array(WebsiteNavigationLinkSchema).min(1).max(20).superRefine((links, context) => {
    const paths = new Set<string>();
    for (const [index, link] of links.entries()) {
      if (paths.has(link.path)) context.addIssue({ code: "custom", message: "Each page can appear once.", path: [index, "path"] });
      paths.add(link.path);
    }
  }),
}).strict();

export const WebsiteNavigationDraftInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  settings: WebsiteNavigationSettingsSchema,
}).strict();

export const AdminWebsiteNavigationSchema = z.object({
  current: z.object({ revision: z.number().int().positive(), settings: WebsiteNavigationSettingsSchema }).nullable(),
  latest: z.object({ revision: z.number().int().positive(), state: z.enum(["draft", "approved", "published", "archived"]), verified: z.boolean(), settings: WebsiteNavigationSettingsSchema }).nullable(),
  latestRevision: z.number().int().nonnegative(),
}).strict();

export const PublicWebsiteNavigationSchema = z.object({
  revision: z.number().int().positive(),
  locale: z.enum(["th", "en"]),
  headerLinks: z.array(z.object({ path: WebsiteNavigationPathSchema, label: z.string().min(1).max(60) }).strict()).max(20),
  footerLinks: z.array(z.object({ path: WebsiteNavigationPathSchema, label: z.string().min(1).max(60) }).strict()).max(20),
  synthetic: z.boolean(),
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
export type WebsiteNavigationSettings = z.infer<typeof WebsiteNavigationSettingsSchema>;
export type AdminWebsiteNavigation = z.infer<typeof AdminWebsiteNavigationSchema>;
export type PublicWebsiteNavigation = z.infer<typeof PublicWebsiteNavigationSchema>;
export type QrOrderingSuspension = z.infer<typeof QrOrderingSuspensionSchema>;
export type ProtectedQrOrderingSuspension = z.infer<typeof ProtectedQrOrderingSuspensionSchema>;
export type QrOrderingSuspensionInput = z.infer<typeof QrOrderingSuspensionInputSchema>;
export type EmergencySuspendedModule = z.infer<typeof EmergencySuspendedModuleSchema>;
export type OperationalEmergencyState = z.infer<typeof OperationalEmergencyStateSchema>;
export type OperationalEmergencyInput = z.infer<typeof OperationalEmergencyInputSchema>;
