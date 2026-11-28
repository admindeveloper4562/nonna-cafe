import {
  CalendarItemResponseSchema,
  CalendarListResponseSchema,
  CalendarOptionsSchema,
  CalendarRevisionsSchema,
  type CalendarDraftInput,
  type CalendarItem,
} from "../../packages/contracts/src";
import type { AdminSession } from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

export async function getCalendarOptions() {
  return request("/calendar/options", undefined, CalendarOptionsSchema);
}

export async function getCalendarItems(from: string, to: string, filters: { channel?: string; campaignId?: string; status?: string }) {
  const query = new URLSearchParams({ from, to });
  if (filters.channel) query.set("channel", filters.channel);
  if (filters.campaignId) query.set("campaignId", filters.campaignId);
  if (filters.status) query.set("status", filters.status);
  return request(`/calendar?${query}`, undefined, CalendarListResponseSchema);
}

export function createCalendarItem(input: CalendarDraftInput, session: AdminSession) {
  return mutate("/calendar", "POST", input, session, CalendarItemResponseSchema);
}

export function editCalendarItem(id: string, input: CalendarDraftInput & { expectedRevision: number }, session: AdminSession) {
  return mutate(`/calendar/${encodeURIComponent(id)}/content`, "PUT", input, session, CalendarItemResponseSchema);
}

export function rescheduleCalendarItem(item: CalendarItem, scheduledAt: string, session: AdminSession) {
  return mutate(`/calendar/${encodeURIComponent(item.id)}/schedule`, "PATCH", { expectedRevision: item.revision, scheduledAt }, session, CalendarItemResponseSchema);
}

export function transitionCalendarItem(item: CalendarItem, action: "submit" | "approve" | "record-publication", session: AdminSession) {
  return mutate(`/calendar/${encodeURIComponent(item.id)}/${action}`, "POST", { expectedRevision: item.revision }, session, CalendarItemResponseSchema);
}

export function getCalendarRevisions(id: string) {
  return request(`/calendar/${encodeURIComponent(id)}/revisions`, undefined, CalendarRevisionsSchema);
}

async function mutate<T>(path: string, method: string, body: unknown, session: AdminSession, schema: import("zod").z.ZodType<T>) {
  return request(path, { method, body: JSON.stringify(body), csrfToken: session.csrfToken }, schema);
}

async function request<T>(path: string, options: { method: string; body: string; csrfToken: string } | undefined, schema: import("zod").z.ZodType<T>): Promise<T> {
  const response = await fetch(`/api/v1/admin${path}`, {
    credentials: "same-origin",
    headers: options ? { "Content-Type": "application/json", "X-CSRF-Token": options.csrfToken } : undefined,
    ...(options ? { method: options.method, body: options.body } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(payload);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Calendar data is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(payload);
}
