import { z } from "zod";

export const PrivacyRecordTypeSchema = z.enum(["reservation", "feedback", "staff"]);
export const PrivacyRequestRecordTypeSchema = z.enum(["reservation", "feedback", "staff", "payment_evidence"]);
export const PrivacyInventoryRecordTypeSchema = z.enum(["reservation", "feedback", "staff", "payment_evidence"]);
export const PrivacyAccessClassSchema = z.enum(["reservation_roles", "feedback_roles", "employee_owner_manager", "reception_upload_owner_manager_review"]);
export const PrivacyRetentionClassSchema = z.enum(["approved_policy_required", "manual_owner_disposition"]);
export const PrivacyRequestTypeSchema = z.enum(["access", "correction", "delete", "anonymize", "offboard", "revoke_token"]);
export const PrivacyRequestInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  requestType: PrivacyRequestTypeSchema,
  recordType: PrivacyRequestRecordTypeSchema,
  targetId: z.string().min(1).max(80),
  correction: z.object({
    guestName: z.string().trim().min(1).max(120).optional(),
    contactType: z.enum(["phone", "email"]).optional(),
    contactValue: z.string().trim().min(3).max(254).optional(),
    specialRequest: z.string().max(500).nullable().optional(),
    comment: z.string().max(1000).nullable().optional(),
    displayName: z.string().trim().min(1).max(120).optional(),
    email: z.string().email().max(254).optional(),
  }).strict().optional(),
}).strict().superRefine((value, context) => {
  if (value.requestType === "offboard" && value.recordType !== "staff") {
    context.addIssue({ code: "custom", path: ["recordType"], message: "Offboarding applies only to staff accounts." });
  }
  if (value.recordType === "staff" && ["delete", "anonymize"].includes(value.requestType)) {
    context.addIssue({ code: "custom", path: ["requestType"], message: "Staff accounts must be offboarded through the account workflow." });
  }
  if (value.requestType === "revoke_token" && value.recordType !== "reservation") {
    context.addIssue({ code: "custom", path: ["recordType"], message: "Status-token revocation applies only to reservations." });
  }
  if (value.recordType === "payment_evidence" && value.requestType !== "access") {
    context.addIssue({ code: "custom", path: ["requestType"], message: "Payment evidence supports access review only; financial records and evidence cannot be deleted or corrected here." });
  }
  if (value.requestType === "correction" && (!value.correction || Object.keys(value.correction).length === 0)) {
    context.addIssue({ code: "custom", path: ["correction"], message: "Provide a field to correct." });
  }
  if (value.requestType !== "correction" && value.correction) {
    context.addIssue({ code: "custom", path: ["correction"], message: "Correction values are allowed only for correction requests." });
  }
  const fields = Object.keys(value.correction ?? {});
  const allowed = value.recordType === "reservation" ? ["guestName", "contactType", "contactValue", "specialRequest"]
    : value.recordType === "feedback" ? ["comment"] : value.recordType === "staff" ? ["displayName", "email"] : [];
  if (fields.some((field) => !allowed.includes(field))) {
    context.addIssue({ code: "custom", path: ["correction"], message: "The correction contains fields that do not apply to this record." });
  }
});
export const PrivacyVerifyInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  result: z.enum(["verified", "rejected"]),
  method: z.enum(["in_person", "existing_channel", "authorized_representative"]).optional(),
}).strict().superRefine((value, context) => {
  if (value.result === "verified" && !value.method) context.addIssue({ code: "custom", path: ["method"], message: "Choose a verification method." });
});
export const PrivacyResolveInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  decision: z.enum(["approve", "deny"]),
  reasonCode: z.enum(["approved", "declined", "legal_hold", "policy_unavailable", "other"]).optional(),
}).strict();
export const PrivacyPolicyDraftInputSchema = z.object({
  recordType: PrivacyRecordTypeSchema,
  purpose: z.string().trim().min(1).max(240),
  retentionDays: z.number().int().min(1).max(36500).nullable(),
}).strict();
// Actual feedback policy management is deliberately narrower than general privacy administration.
export const FeedbackRetentionDraftSchema = PrivacyPolicyDraftInputSchema.omit({ recordType: true }).strict();
const feedbackPolicyReference = z.object({ id: z.string().min(1).max(80), revision: z.number().int().positive() }).strict();
export const FeedbackRetentionActivateSchema = z.object({
  expectedRevision: z.number().int().positive(), expectedActive: feedbackPolicyReference.nullable(), confirmed: z.literal(true),
}).strict();
export const FeedbackRetentionRetireSchema = z.object({ expectedRevision: z.number().int().positive(), confirmed: z.literal(true) }).strict();
export const FeedbackRetentionResultSchema = z.object({ id: z.string(), state: z.enum(["draft", "active", "retired"]), revision: z.number().int().positive() });
export const FeedbackRetentionManagementSchema = z.object({
  activationAllowed: z.boolean(),
  policies: z.array(FeedbackRetentionResultSchema.extend({
    purpose: z.string(), retentionDays: z.number().int().min(1).max(36500).nullable(),
    approvedAt: z.string().nullable(),
  })),
  eligibleCount: z.number().int().nonnegative().nullable(),
});
export type FeedbackRetentionManagement = z.infer<typeof FeedbackRetentionManagementSchema>;
export const PrivacyHoldInputSchema = z.object({
  recordType: PrivacyRecordTypeSchema,
  recordId: z.string().min(1).max(80),
  reasonCode: z.enum(["legal_review", "dispute", "regulatory_request", "other"]),
}).strict();
export const PrivacyExceptionInputSchema = z.object({
  recordType: PrivacyRecordTypeSchema,
  recordId: z.string().min(1).max(80),
  reasonCode: z.enum(["legal_review", "dispute", "operational_need", "other"]),
  expiresAt: z.string().datetime().nullable(),
}).strict();
export const EmployeeRetentionPhotoSchema = z.object({
  photoId: z.string(), employeeRecordId: z.string(), employeeId: z.string(), uploadedAt: z.string(),
  replacedAt: z.string().nullable(), terminatedAt: z.string().nullable(),
  reasonCode: z.enum(["photo_replaced_30_days", "former_employee_photo_90_days"]).nullable(),
  eligibleAt: z.string().nullable(), eligible: z.boolean(), activeLegalHold: z.boolean(),
  activeException: z.boolean(), dispositionStatus: z.enum(["retained", "disposing", "disposed"]),
});
export const EmployeeRetentionMetadataSchema = z.object({
  employeeRecordId: z.string(), employeeId: z.string(), terminatedAt: z.string(), eligibleAt: z.string(),
  eligible: z.boolean(), activeLegalHold: z.boolean(), activeException: z.boolean(),
  dispositionStatus: z.enum(["retained", "disposed"]),
});
export const EmployeeRetentionDispositionInputSchema = z.object({ expectedEligibilityAt: z.string().datetime() }).strict();
export const EmployeeRetentionDispositionResultSchema = z.object({
  id: z.string(), dispositionType: z.enum(["employee_photo", "staff_metadata"]), status: z.enum(["disposing", "disposed"]),
});

export const PrivacyAdminResponseSchema = z.object({
  policyActivationAllowed: z.boolean(),
  policies: z.array(z.object({
    id: z.string(), recordType: PrivacyRecordTypeSchema, purpose: z.string(), retentionDays: z.number().int().nullable(),
    state: z.enum(["draft", "active", "retired"]), revision: z.number().int(), approvedAt: z.string().nullable(), isSynthetic: z.boolean(),
  })),
  inventory: z.array(z.object({
    id: z.string(), recordType: PrivacyInventoryRecordTypeSchema, sourceTable: z.string(), purpose: z.string(),
    containsPersonalData: z.boolean(), accessClass: PrivacyAccessClassSchema, retentionClass: PrivacyRetentionClassSchema,
  })),
  requests: z.array(z.object({
    id: z.string(), requestType: PrivacyRequestTypeSchema, recordType: PrivacyRequestRecordTypeSchema,
    targetReference: z.string().nullable(),
    identityStatus: z.enum(["pending", "verified", "rejected"]), status: z.enum(["open", "approved", "completed", "denied"]),
    decisionCode: z.string().nullable(), assignedTo: z.string().nullable(), revision: z.number().int(), createdAt: z.string(), resolvedAt: z.string().nullable(),
    legalHold: z.boolean(),
  })),
  holds: z.array(z.object({ id: z.string(), recordType: PrivacyRecordTypeSchema, recordId: z.string(), reasonCode: z.string(), active: z.boolean(), revision: z.number().int(), createdAt: z.string() })),
  exceptions: z.array(z.object({ id: z.string(), recordType: PrivacyRecordTypeSchema, reasonCode: z.string(), expiresAt: z.string().nullable(), active: z.boolean(), revision: z.number().int(), createdAt: z.string() })),
  retention: z.object({
    configured: z.boolean(), eligibleCounts: z.record(PrivacyRecordTypeSchema, z.number().int().nonnegative()),
    employeePhotos: z.array(EmployeeRetentionPhotoSchema).max(100),
    employeeMetadata: z.array(EmployeeRetentionMetadataSchema).max(100),
  }),
});
export const ProtectedPrivacyRetentionPreviewSchema = z.object({
  scope: z.literal("actual"), environment: z.enum(["staging", "production", "test"]), previewOnly: z.literal(true), deletionPerformed: z.literal(false),
  asOf: z.string().datetime(),
  records: z.array(z.object({
    recordType: z.enum(["reservation", "feedback"]),
    policyStatus: z.enum(["missing", "draft", "active", "retired"]),
    policyRevision: z.number().int().nullable(), retentionDays: z.number().int().nullable(),
    eligibleCount: z.number().int().nonnegative(),
  })),
  exclusions: z.object({
    paymentEvidence: z.literal("manual_owner_disposition_360_days"),
    financialRecords: z.literal("excluded_pending_legal_retention_policy"),
    employeePhotos: z.literal("listed_in_employee_history_and_manual_owner_disposition"),
    employeeMetadata: z.literal("excluded_pending_actual_employee_metadata_lifecycle"),
  }),
});
export const PrivacyRequestResultSchema = z.object({
  id: z.string(), status: z.enum(["open", "approved", "completed", "denied"]), identityStatus: z.enum(["pending", "verified", "rejected"]), revision: z.number().int(),
  record: z.record(z.string(), z.unknown()).optional(),
});
export const PrivacyRequestDetailSchema = z.object({
  id: z.string(), requestType: PrivacyRequestTypeSchema, recordType: PrivacyRequestRecordTypeSchema, targetReference: z.string().nullable(),
  correction: z.record(z.string(), z.unknown()).nullable(), identityStatus: z.enum(["pending", "verified", "rejected"]),
  status: z.enum(["open", "approved", "completed", "denied"]), revision: z.number().int(), createdAt: z.string(),
});

export type PrivacyAdminResponse = z.infer<typeof PrivacyAdminResponseSchema>;
export type PrivacyRequestInput = z.infer<typeof PrivacyRequestInputSchema>;
export type ProtectedPrivacyRetentionPreview = z.infer<typeof ProtectedPrivacyRetentionPreviewSchema>;
