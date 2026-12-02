export type ProviderAdapterErrorCode =
  | "delivery_disabled"
  | "credential_missing"
  | "reply_to_missing"
  | "invalid_message"
  | "provider_transport_failed"
  | "provider_request_rejected";

export class ProviderAdapterError extends Error {
  constructor(readonly code: ProviderAdapterErrorCode, readonly retryable = false) {
    super(code);
    this.name = "ProviderAdapterError";
  }
}

export type ProviderSubmission = { accepted: true; providerRequestId?: string };
// The caller must reuse the outbox item's stable key on every retry.
export type EmailMessage = { idempotencyKey: string; to: string[]; subject: string; text: string };
// LINE retry keys must be stable hexadecimal UUIDs across retries.
export type LineTextMessage = { retryKey: string; recipientId: string; text: string };

type AdapterConfig = { deliveryEnabled?: string; fetcher?: typeof fetch; replyTo?: string };
const resendSender = "NONNA Café <nonna@astarianhq.com>";

/**
 * Resend callers must pass the explicit delivery flag, runtime secret and
 * monitored reply-to after provider and policy approval. Acceptance is not delivery.
 */
export function createResendAdapter(config: AdapterConfig & { apiKey?: string }) {
  const fetcher = config.fetcher ?? fetch;
  return {
    async sendEmail(message: EmailMessage): Promise<ProviderSubmission> {
      assertReady(config.deliveryEnabled, config.apiKey);
      const replyTo = config.replyTo?.trim();
      if (!replyTo || /[\r\n]/.test(replyTo)) throw new ProviderAdapterError("reply_to_missing");
      if (!message.idempotencyKey.trim() || message.idempotencyKey.length > 256
        || !message.to.length || message.to.some((recipient) => !recipient.trim())
        || !message.subject.trim() || !message.text.trim()) {
        throw new ProviderAdapterError("invalid_message");
      }
      const { idempotencyKey, ...payload } = message;
      const response = await send(fetcher, "https://api.resend.com/emails", config.apiKey!,
        { ...payload, from: resendSender, reply_to: replyTo }, { "Idempotency-Key": idempotencyKey });
      const result = await response.json().catch(() => null) as { id?: unknown } | null;
      return { accepted: true, ...(typeof result?.id === "string" ? { providerRequestId: result.id } : {}) };
    },
  };
}

export function createLineAdapter(config: AdapterConfig & { channelAccessToken?: string }) {
  const fetcher = config.fetcher ?? fetch;
  return {
    async sendText(message: LineTextMessage): Promise<ProviderSubmission> {
      assertReady(config.deliveryEnabled, config.channelAccessToken);
      if (!isUuid(message.retryKey) || !message.recipientId.trim() || !message.text.trim()) {
        throw new ProviderAdapterError("invalid_message");
      }
      const response = await send(fetcher, "https://api.line.me/v2/bot/message/push", config.channelAccessToken!, {
        to: message.recipientId,
        messages: [{ type: "text", text: message.text }],
      }, { "X-Line-Retry-Key": message.retryKey }, "x-line-accepted-request-id");
      const providerRequestId = response.headers.get(response.status === 409 ? "x-line-accepted-request-id" : "x-line-request-id") ?? undefined;
      return { accepted: true, ...(providerRequestId ? { providerRequestId } : {}) };
    },
  };
}

function assertReady(enabled: string | undefined, credential: string | undefined): asserts credential is string {
  if (enabled !== "true") throw new ProviderAdapterError("delivery_disabled");
  if (!credential?.trim()) throw new ProviderAdapterError("credential_missing");
}

async function send(fetcher: typeof fetch, url: string, credential: string, payload: unknown,
  idempotencyHeader: Record<string, string>, acceptedConflictHeader?: string) {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json", ...idempotencyHeader },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ProviderAdapterError("provider_transport_failed", true);
  }
  const duplicateAccepted = response.status === 409 && Boolean(acceptedConflictHeader && response.headers.get(acceptedConflictHeader));
  if (!response.ok && !duplicateAccepted) throw new ProviderAdapterError("provider_request_rejected", response.status === 429 || response.status >= 500);
  return response;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
