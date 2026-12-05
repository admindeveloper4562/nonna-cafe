import {
  OperationalEmergencyStateSchema,
  EmergencySuspendedModuleSchema,
  OperationalEmergencyReasonSchema,
  QrOrderingSuspensionValueSchema,
  type OperationalEmergencyState,
  type EmergencySuspendedModule,
} from "../../packages/contracts/src";
import type { RuntimeEnvironment } from "./environment-policy";
import { z } from "zod";

const settingKey = "operational_emergency_suspension";
const legacyQrSettingKey = "qr_ordering_emergency";
const StoredValueSchema = z.object({
  suspendedModules: z.array(EmergencySuspendedModuleSchema).max(5).refine((items) => new Set(items).size === items.length),
  reasonCode: OperationalEmergencyReasonSchema.nullable(),
}).strict().refine((value) => (value.suspendedModules.length > 0) === (value.reasonCode !== null));

export async function readOperationalEmergency(db: D1Database, synthetic: boolean): Promise<OperationalEmergencyState | null> {
  const scope = synthetic
    ? "COALESCE(author.is_synthetic, 1) = 1"
    : "author.is_synthetic = 0";
  const select = (includeTimestamp: boolean) => db.prepare(`SELECT revision.revision, revision.value_json AS valueJson
      ${includeTimestamp ? ", revision.created_at AS updatedAt" : ""}
      FROM settings_revisions revision
      LEFT JOIN users author ON author.id = revision.author_id
      WHERE revision.setting_key = ? AND revision.state = 'published' AND ${scope}
      ORDER BY revision.revision DESC LIMIT 1`).bind(settingKey)
    .first<{ revision: number; valueJson: string; updatedAt?: string }>();
  let row;
  try {
    row = await select(true);
  } catch (error) {
    // Older isolated SQLite fixtures omit created_at. Only synthetic reads may tolerate that fixture shape.
    if (!synthetic) throw error;
    row = await select(false);
  }
  if (!row) return synthetic
    ? await legacyQrEmergencyState(db, true)
      ?? OperationalEmergencyStateSchema.parse({ configured: true, revision: 0, suspendedModules: [], reasonCode: null, updatedAt: null })
    : await legacyQrEmergencyState(db, false)
      ?? OperationalEmergencyStateSchema.parse({ configured: false, revision: 0, suspendedModules: [], reasonCode: null, updatedAt: null });
  try {
    const value = StoredValueSchema.parse(JSON.parse(row.valueJson));
    return OperationalEmergencyStateSchema.parse({ configured: true, revision: row.revision,
      suspendedModules: value.suspendedModules, reasonCode: value.reasonCode, updatedAt: row.updatedAt ?? null });
  } catch {
    return OperationalEmergencyStateSchema.parse({ configured: false, revision: 0,
      suspendedModules: [], reasonCode: null, updatedAt: null });
  }
}

async function legacyQrEmergencyState(db: D1Database, synthetic: boolean): Promise<OperationalEmergencyState | null> {
  const scope = synthetic ? "COALESCE(author.is_synthetic, 1) = 1" : "author.is_synthetic = 0";
  const select = (includeTimestamp: boolean) => db.prepare(`SELECT revision.value_json AS valueJson
    ${includeTimestamp ? ", revision.created_at AS updatedAt" : ""}
    FROM settings_revisions revision LEFT JOIN users author ON author.id = revision.author_id
    WHERE revision.setting_key = ? AND revision.state = 'published' AND ${scope}
    ORDER BY revision.revision DESC LIMIT 1`).bind(legacyQrSettingKey)
    .first<{ valueJson: string; updatedAt?: string }>();
  let row;
  try {
    row = await select(true);
  } catch (error) {
    if (!synthetic) throw error;
    row = await select(false);
  }
  if (!row) return null;
  try {
    const value = QrOrderingSuspensionValueSchema.parse(JSON.parse(row.valueJson));
    if (!value.suspended) return null;
    return OperationalEmergencyStateSchema.parse({ configured: false, revision: 0,
      suspendedModules: ["guest_ordering"], reasonCode: "other", updatedAt: row.updatedAt ?? null });
  } catch {
    return OperationalEmergencyStateSchema.parse({ configured: false, revision: 0,
      suspendedModules: [], reasonCode: null, updatedAt: null });
  }
}

export async function hasOperationalEmergencyRevision(db: D1Database, synthetic: boolean) {
  const scope = synthetic
    ? "COALESCE((SELECT author.is_synthetic FROM users author WHERE author.id = revision.author_id), 1) = 1"
    : "EXISTS (SELECT 1 FROM users author WHERE author.id = revision.author_id AND author.is_synthetic = 0)";
  const row = await db.prepare(`SELECT 1 AS present FROM settings_revisions revision
    WHERE revision.setting_key = ? AND revision.state = 'published' AND ${scope} LIMIT 1`).bind(settingKey)
    .first<{ present: number }>();
  return Boolean(row);
}

export function emergencyIntakeModule(method: string, path: string): EmergencySuspendedModule | null {
  if (method.toUpperCase() !== "POST") return null;
  const normalized = path.replace(/\/+$/, "") || "/";
  if (normalized === "/api/v1/reservations" || normalized === "/api/v1/reservations/actual"
    || /^\/api\/v1\/staff\/protected\/reservations\/[^/]+\/arrive$/.test(normalized)) return "reservations";
  if (normalized === "/api/v1/public/orders" || normalized === "/api/v1/public/service-requests"
    || /^\/api\/v1\/public\/tables\/[a-f0-9]{48}\/resolve$/.test(normalized)) return "guest_ordering";
  if (/^\/api\/v1\/(?:protected\/)?staff\/dining-sessions\/[^/]+\/orders$/.test(normalized)) return "staff_ordering";
  if (/^\/api\/v1\/staff\/billing\/sessions\/[^/]+\/request$/.test(normalized)) return "billing";
  if (normalized === "/api/v1/staff/service-days/open" || normalized === "/api/v1/protected/actual/service-days/open") return "service_day";
  return null;
}

/** Apply the emergency gate only to an operation whose validated deployment flag requests it. */
export function emergencyControlRequired(env: RuntimeEnvironment, module: EmergencySuspendedModule): boolean {
  switch (module) {
    case "reservations":
      return env.RESERVATIONS_ENABLED === "true" || env.PROTECTED_ACTUAL_RESERVATIONS_ENABLED === "true"
        || env.PROTECTED_ACTUAL_ARRIVALS_ENABLED === "true";
    case "guest_ordering":
      return env.PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED === "true";
    case "staff_ordering":
      return env.PROTECTED_STAFF_ORDERING_ENABLED === "true";
    case "service_day":
      return env.PROTECTED_SERVICE_DAYS_ENABLED === "true";
    // The actual billing module is not yet implemented or activatable.
    case "billing":
      return false;
  }
}

export const OPERATIONAL_EMERGENCY_SETTING_KEY = settingKey;
