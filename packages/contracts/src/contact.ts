import { z } from "zod";

const contactText = (max: number) => z.string().trim().min(1).max(max).refine(
  (value) => !Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127;
  }),
  "Remove control characters.",
);

export const ContactTopicSchema = z.enum(["general", "reservation", "event", "media", "privacy", "other"]);
export const ContactSubmissionSchema = z.object({
  locale: z.enum(["th-TH", "en"]),
  privacyRevision: z.number().int().positive(),
  privacyNoticeAccepted: z.literal(true),
  name: contactText(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  topic: ContactTopicSchema,
  message: contactText(3000),
}).strict();

export const ContactReceiptSchema = z.object({
  reference: z.string().regex(/^CNT-[A-F0-9]{8}$/),
  createdAt: z.string().datetime(),
});

export const ContactStatusSchema = z.enum(["new", "in_progress", "resolved", "spam", "disposed"]);
export const AdminContactItemSchema = z.object({
  id: z.string().uuid(),
  reference: z.string().regex(/^CNT-[A-F0-9]{8}$/),
  locale: z.enum(["th-TH", "en"]),
  name: z.string(),
  email: z.string().email(),
  topic: ContactTopicSchema,
  message: z.string(),
  privacyRevision: z.number().int().positive(),
  status: ContactStatusSchema,
  revision: z.number().int().positive(),
  synthetic: z.boolean(),
  legalHold: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  retentionEligibleAt: z.string().datetime().nullable(),
});
export const AdminContactListSchema = z.object({ items: z.array(AdminContactItemSchema), total: z.number().int().nonnegative(),
  offset: z.number().int().nonnegative(), limit: z.number().int().positive().max(100) });

export const ContactStatusInputSchema = z.object({ expectedRevision: z.number().int().positive(), status: z.enum(["new", "in_progress", "resolved", "spam"]) }).strict();
export const ContactLegalHoldInputSchema = z.object({ expectedRevision: z.number().int().positive(), enabled: z.boolean() }).strict();
export const ContactDispositionInputSchema = z.object({ expectedRevision: z.number().int().positive(), action: z.literal("anonymize") }).strict();
export const ContactMutationResultSchema = z.object({ id: z.string().uuid(), revision: z.number().int().positive(), status: ContactStatusSchema.optional(), legalHold: z.boolean().optional() });
export const ContactDispositionResultSchema = z.object({ reference: z.string().regex(/^CNT-[A-F0-9]{8}$/), disposedAt: z.string().datetime(), action: z.literal("anonymized"), synthetic: z.literal(true) });

export type ContactSubmission = z.infer<typeof ContactSubmissionSchema>;
export type ContactReceipt = z.infer<typeof ContactReceiptSchema>;
export type ContactTopic = z.infer<typeof ContactTopicSchema>;
export type AdminContactItem = z.infer<typeof AdminContactItemSchema>;
export type ContactStatus = z.infer<typeof ContactStatusSchema>;
