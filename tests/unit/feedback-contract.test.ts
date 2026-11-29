import { describe, expect, it } from "vitest";
import { FeedbackSubmissionSchema } from "../../packages/contracts/src";

describe("feedback comment validation", () => {
  const input = { locale: "en", overallRating: 4, foodRating: null, serviceRating: null, atmosphereRating: null, comment: null, noticeVersion: "synthetic-v1", privacyNoticeAccepted: true } as const;

  it("rejects disallowed control characters while retaining whitespace and Thai text", () => {
    expect(FeedbackSubmissionSchema.safeParse({ ...input, comment: "รสชาติดี\nขอบคุณ" }).success).toBe(true);
    expect(FeedbackSubmissionSchema.safeParse({ ...input, comment: "bad\u0007text" }).success).toBe(false);
    expect(FeedbackSubmissionSchema.safeParse({ ...input, comment: "bad\u007ftext" }).success).toBe(false);
  });
});
