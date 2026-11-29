import { ApiErrorSchema, FeedbackReceiptSchema, FeedbackSubmissionSchema, type FeedbackSubmission } from "../../packages/contracts/src";

export class FeedbackApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); this.name = "FeedbackApiError"; }
}

export async function submitFeedback(input: FeedbackSubmission, idempotencyKey: string) {
  const response = await fetch("/api/v1/feedback", {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json", "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(FeedbackSubmissionSchema.parse(input)),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new FeedbackApiError(response.status, error.success ? error.data.message : "Feedback is unavailable.");
  }
  return FeedbackReceiptSchema.parse(body);
}
