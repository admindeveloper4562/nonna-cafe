import { describe, expect, it } from "vitest";
import { PaymentEvidenceReviewInputSchema } from "../../packages/contracts/src/payment-evidence";
import { inspectPaymentEvidenceImage } from "../../src/modules/payment-evidence";

describe("payment evidence image validation", () => {
  it("accepts supported image signatures only when declared types match", () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0xff, 0xd9]);
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/A0cAAAAASUVORK5CYII="),
      (character) => character.charCodeAt(0));
    const webp = new Uint8Array(20);
    webp.set([82, 73, 70, 70, 12, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 32]);

    expect(inspectPaymentEvidenceImage(jpeg, "image/jpeg")).toEqual({ contentType: "image/jpeg", extension: "jpg" });
    expect(inspectPaymentEvidenceImage(png, "image/png")).toEqual({ contentType: "image/png", extension: "png" });
    expect(inspectPaymentEvidenceImage(webp, "image/webp")).toEqual({ contentType: "image/webp", extension: "webp" });
    expect(inspectPaymentEvidenceImage(png, "image/jpeg")).toBeNull();
    expect(inspectPaymentEvidenceImage(new TextEncoder().encode("<svg>"), "image/svg+xml")).toBeNull();
  });

  it("requires a bounded reason code when a reviewer rejects evidence", () => {
    expect(PaymentEvidenceReviewInputSchema.safeParse({ expectedRevision: 2, decision: "accepted" }).success).toBe(true);
    expect(PaymentEvidenceReviewInputSchema.safeParse({ expectedRevision: 2, decision: "rejected" }).success).toBe(false);
    expect(PaymentEvidenceReviewInputSchema.safeParse({ expectedRevision: 2, decision: "rejected", reason: "other" }).success).toBe(true);
    expect(PaymentEvidenceReviewInputSchema.safeParse({ expectedRevision: 2, decision: "accepted", reason: "free text" }).success).toBe(false);
  });
});
