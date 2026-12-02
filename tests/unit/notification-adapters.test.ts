import { describe, expect, it, vi } from "vitest";
import { createLineAdapter, createResendAdapter, type EmailMessage } from "../../src/providers/notification-adapters";

describe("external notification adapters", () => {
  it("fails closed without the explicit enable flag or provider credential", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const disabled = createResendAdapter({ apiKey: "test-key", fetcher });
    const missingToken = createLineAdapter({ deliveryEnabled: "true", fetcher });

    await expect(disabled.sendEmail({ idempotencyKey: "test-1", to: ["guest@example.invalid"], subject: "Test", text: "Test" }))
      .rejects.toMatchObject({ code: "delivery_disabled" });
    await expect(missingToken.sendText({ retryKey: "123e4567-e89b-12d3-a456-426614174000", recipientId: "U123", text: "Test" }))
      .rejects.toMatchObject({ code: "credential_missing" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails closed when the monitored reply-to mailbox is not configured", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const adapter = createResendAdapter({ deliveryEnabled: "true", apiKey: "test-key", fetcher });

    await expect(adapter.sendEmail({ idempotencyKey: "test-1", to: ["guest@example.invalid"], subject: "Test", text: "Test" }))
      .rejects.toMatchObject({ code: "reply_to_missing" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("submits Resend messages through an injected transport without exposing the key", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id: "resend-1" }), { status: 200 }));
    const adapter = createResendAdapter({ deliveryEnabled: "true", apiKey: "test-resend-secret", replyTo: "support@example.invalid", fetcher });

    await expect(adapter.sendEmail({ idempotencyKey: "reservation-requested:reservation-1", to: ["guest@example.invalid"], subject: "Receipt", text: "Ready" }))
      .resolves.toEqual({ accepted: true, providerRequestId: "resend-1" });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init).toMatchObject({ method: "POST", headers: {
      Authorization: "Bearer test-resend-secret", "Content-Type": "application/json", "Idempotency-Key": "reservation-requested:reservation-1",
    } });
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "NONNA Café <nonna@astarianhq.com>", to: ["guest@example.invalid"], subject: "Receipt", text: "Ready", reply_to: "support@example.invalid",
    });
  });

  it("submits LINE text through an injected transport and reports provider acceptance only", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200, headers: { "x-line-request-id": "line-1" } }));
    const retryKey = "123e4567-e89b-12d3-a456-426614174000";
    const adapter = createLineAdapter({ deliveryEnabled: "true", channelAccessToken: "test-line-secret", fetcher });

    await expect(adapter.sendText({ retryKey, recipientId: "U123", text: "Ready" })).resolves.toEqual({ accepted: true, providerRequestId: "line-1" });
    expect(fetcher).toHaveBeenCalledWith("https://api.line.me/v2/bot/message/push", expect.objectContaining({
      method: "POST", headers: { Authorization: "Bearer test-line-secret", "Content-Type": "application/json", "X-Line-Retry-Key": retryKey },
      body: JSON.stringify({ to: "U123", messages: [{ type: "text", text: "Ready" }] }),
    }));
  });

  it("treats LINE's accepted duplicate retry response as accepted", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", {
      status: 409, headers: { "x-line-accepted-request-id": "line-accepted-1" },
    }));
    const adapter = createLineAdapter({ deliveryEnabled: "true", channelAccessToken: "test-line-secret", fetcher });

    await expect(adapter.sendText({ retryKey: "123e4567-e89b-12d3-a456-426614174000", recipientId: "U123", text: "Ready" }))
      .resolves.toEqual({ accepted: true, providerRequestId: "line-accepted-1" });
  });

  it("does not treat an unrelated LINE conflict as an accepted retry", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("private provider detail", { status: 409 }));
    const adapter = createLineAdapter({ deliveryEnabled: "true", channelAccessToken: "test-line-secret", fetcher });

    await expect(adapter.sendText({ retryKey: "123e4567-e89b-12d3-a456-426614174000", recipientId: "U123", text: "Ready" }))
      .rejects.toMatchObject({ code: "provider_request_rejected", retryable: false, message: "provider_request_rejected" });
  });

  it("returns sanitized transient provider errors without reading provider response bodies", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("private provider detail", { status: 503 }));
    const adapter = createLineAdapter({ deliveryEnabled: "true", channelAccessToken: "test-line-secret", fetcher });

    await expect(adapter.sendText({ retryKey: "123e4567-e89b-12d3-a456-426614174000", recipientId: "U123", text: "Ready" })).rejects.toMatchObject({
      code: "provider_request_rejected", retryable: true, message: "provider_request_rejected",
    });
  });

  it("marks provider rate limits retryable without exposing response details", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("private provider detail", { status: 429 }));
    const adapter = createResendAdapter({ deliveryEnabled: "true", apiKey: "test-resend-secret", replyTo: "support@example.invalid", fetcher });
    const callerSuppliedSender = {
      idempotencyKey: "reservation-requested:reservation-1", from: "NONNA <test@example.invalid>",
      reply_to: "attacker@example.invalid",
      to: ["guest@example.invalid"], subject: "Receipt", text: "Ready",
    } as EmailMessage;

    await expect(adapter.sendEmail(callerSuppliedSender)).rejects.toMatchObject({
      code: "provider_request_rejected", retryable: true, message: "provider_request_rejected",
    });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "NONNA Café <nonna@astarianhq.com>", reply_to: "support@example.invalid",
      to: ["guest@example.invalid"], subject: "Receipt", text: "Ready",
    });
  });
});
