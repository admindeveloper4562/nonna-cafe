import { z } from "zod";

export const EmployeeClassificationSchema = z.enum(["S", "R", "C", "M", "O"]);
export const EmployeeEmploymentStatusSchema = z.enum(["active", "sick_leave", "vacation_leave", "resigned", "suspended"]);
export const EmployeeIdSchema = z.string().regex(/^[SRCM]\d{3,}$/);
export const EmployeePinSchema = z.string().regex(/^\d{6}$/);
export const EmployeePinSetupInputSchema = z.object({
  employeeId: EmployeeIdSchema,
  initialPin: EmployeePinSchema,
  pin: EmployeePinSchema,
  pinConfirmation: EmployeePinSchema,
}).strict();
export const ProtectedEmployeePinSetupInputSchema = z.object({
  employeeId: EmployeeIdSchema,
  setupCode: z.string().regex(/^[a-f0-9]{64}$/),
  pin: EmployeePinSchema,
  pinConfirmation: EmployeePinSchema,
}).strict().superRefine((value, context) => {
  if (value.pin === "000000") context.addIssue({ code: "custom", path: ["pin"], message: "Choose a non-default PIN." });
  if (value.pin !== value.pinConfirmation) context.addIssue({ code: "custom", path: ["pinConfirmation"], message: "PIN confirmation must match." });
});
export const EmployeePinLoginInputSchema = z.object({ employeeId: EmployeeIdSchema, pin: EmployeePinSchema }).strict();
export const EmployeePinResetInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();
export const EmployeeIdReleaseInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();

const EmployeeFieldsSchema = z.object({
  classification: EmployeeClassificationSchema,
  fullName: z.string().trim().min(1).max(160),
  nickname: z.string().trim().max(80).nullable(),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().max(40).nullable(),
  position: z.string().trim().min(1).max(120),
  employmentStartedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  internalNotes: z.string().max(1000).nullable(),
  employmentStatus: EmployeeEmploymentStatusSchema,
}).strict();

function validateStartDate(value: { employmentStartedOn: string | null }, context: z.RefinementCtx) {
  if (!value.employmentStartedOn) return;
  const parsed = new Date(`${value.employmentStartedOn}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value.employmentStartedOn) {
    context.addIssue({ code: "custom", path: ["employmentStartedOn"], message: "Choose a valid calendar date." });
  }
}

export const EmployeeCreateInputSchema = EmployeeFieldsSchema.superRefine(validateStartDate);
export const EmployeeEditInputSchema = EmployeeFieldsSchema.extend({ expectedRevision: z.number().int().positive() }).superRefine(validateStartDate);
export const AdminEmployeeSchema = EmployeeFieldsSchema.extend({
  id: z.string().min(1),
  employeeId: z.string().regex(/^[SRCMO]\d{3,}$/),
  userId: z.string().nullable(),
  supervisorUserId: z.string().nullable(),
  accessStatus: z.enum(["not_provisioned", "invited", "active", "disabled"]),
  pinSetupStatus: z.enum(["not_started", "pending", "expired", "active"]),
  pinSetupExpiresAt: z.string().nullable(),
  profilePhotoUploadedAt: z.string().nullable(),
  revision: z.number().int().positive(),
});
export const AdminEmployeesSchema = z.object({ employees: z.array(AdminEmployeeSchema), synthetic: z.boolean(), photoWriteEnabled: z.boolean() });
export const AdminEmployeeMutationSchema = z.object({ id: z.string(), employeeId: z.string(), classification: EmployeeClassificationSchema, revision: z.number().int().positive(), setupExpiresAt: z.string().nullable().optional() });
export const EmployeePinSetupMutationSchema = z.object({ employeeId: EmployeeIdSchema, setupExpiresAt: z.string(), pinSetupStatus: z.literal("pending"), revision: z.number().int().positive() });
export const ProtectedEmployeePinSetupIssueSchema = EmployeePinSetupMutationSchema.extend({ setupCode: z.string().regex(/^[a-f0-9]{64}$/) });
export const ProtectedEmployeePinSetupResultSchema = z.object({ enrolled: z.literal(true), employeeId: EmployeeIdSchema, emailVerificationRequired: z.boolean() });
export const EmployeeIdReleaseMutationSchema = z.object({ employeeId: z.string(), released: z.literal(true) });
export const EmployeeProfilePhotoMutationSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]), byteSize: z.number().int().positive(), uploadedAt: z.string(),
});
export const AdminEmployeeHistorySchema = z.object({
  employeeId: z.string(),
  photoDispositionEnabled: z.boolean(),
  history: z.array(z.object({
    displayId: z.string(), classification: EmployeeClassificationSchema,
    assignedAt: z.string(), retiredAt: z.string().nullable(), retiredReason: z.string().nullable(),
  })),
  profilePhotos: z.array(z.object({
    photoId: z.string(),
    contentType: z.enum(["image/jpeg", "image/png", "image/webp"]), byteSize: z.number().int().positive(),
    uploadedAt: z.string(), replacedAt: z.string().nullable(),
    dispositionStatus: z.enum(["retained", "disposing", "disposed"]),
    reasonCode: z.enum(["photo_replaced_30_days", "former_employee_photo_90_days"]).nullable(),
    eligibilityAt: z.string().nullable(), eligible: z.boolean(), activeLegalHold: z.boolean(), activeException: z.boolean(),
  })),
});

export type EmployeeClassification = z.infer<typeof EmployeeClassificationSchema>;
export type EmployeeCreateInput = z.infer<typeof EmployeeCreateInputSchema>;
export type EmployeeEditInput = z.infer<typeof EmployeeEditInputSchema>;
export type AdminEmployee = z.infer<typeof AdminEmployeeSchema>;
