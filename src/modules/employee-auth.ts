import { Hono } from "hono";
import {
  EmployeePinLoginInputSchema,
  EmployeePinSetupInputSchema,
  ProtectedEmployeePinSetupInputSchema,
  ProtectedEmployeePinSetupResultSchema,
} from "../../packages/contracts/src";
import {
  apiFailure,
  digest,
  isLocalDevelopment,
  protectedExecutionEnabled,
  randomToken,
  sameOrigin,
  sessionCookie,
  sessionProfile,
  type RequestContext,
  type RequestEnvironment,
} from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { protectedEmployeePinSetupAuthorized } from "../runtime/environment-policy";

const pinIterations = 200_000;
const cooldownMs = 5 * 60 * 1000;
const absoluteSessionMs = 12 * 60 * 60 * 1000;
const idleSessionMs = 30 * 60 * 1000;
const sessionLimit = 3;

export const employeeAuthApi = new Hono<RequestEnvironment>();

type PendingEmployee = {
  employeeRecordId: string;
  employeeId: string;
  userId: string | null;
  classification: "S" | "R" | "C" | "M";
  employmentStatus: string;
  email: string;
  fullName: string;
  revision: number;
  setupExpiresAt: string;
  activatedAt: string | null;
  pinSalt: string | null;
  pinHash: string | null;
  pinIterations: number | null;
  failedAttempts: number;
  lockedUntil: string | null;
};

type EmployeeAccount = {
  id: string;
  email: string;
  displayName: string;
  role: "manager" | "staff";
  status: string;
  authProvider: string;
  revision?: number;
  isSynthetic?: number;
  verifiedEmailHash?: string | null;
};

employeeAuthApi.post("/employee/setup", async (context) => {
  if (!isLocalDevelopment(context)) return notFound(context);
  if (!sameOrigin(context)) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.env.DB) return unavailable(context);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "Employee ID and PIN details are required.", 400);
  }

  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The setup details are too large.", 413);
  const parsed = EmployeePinSetupInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the employee ID and six-digit PIN fields.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "setup", [issue.message]])));
  if (parsed.data.pin !== parsed.data.pinConfirmation) {
    return apiFailure(context, "INVALID_REQUEST", "Enter the same personal PIN twice.", 422, { pinConfirmation: ["PIN confirmation must match."] });
  }
  if (parsed.data.pin === "000000") {
    return apiFailure(context, "INVALID_REQUEST", "Choose a personal PIN that differs from the initial PIN.", 422, { pin: ["Choose a new six-digit PIN."] });
  }

  const now = new Date().toISOString();
  const employee = await context.env.DB.prepare(`SELECT employee.id AS employeeRecordId, employee.employee_id AS employeeId,
      employee.user_id AS userId, employee.classification, employee.employment_status AS employmentStatus,
      employee.email, employee.full_name AS fullName, employee.revision,
      credential.setup_expires_at AS setupExpiresAt, credential.activated_at AS activatedAt,
      credential.pin_salt AS pinSalt, credential.pin_hash AS pinHash,
      credential.pin_iterations AS pinIterations, credential.failed_attempts AS failedAttempts,
      credential.locked_until AS lockedUntil
    FROM employee_records employee
    JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE employee.employee_id = ? AND employee.classification IN ('S', 'R', 'C', 'M')
    LIMIT 1`).bind(parsed.data.employeeId).first<PendingEmployee>();
  if (!employee) return unauthorized(context);
  if (employee.employmentStatus === "resigned" || employee.employmentStatus === "suspended") return unauthorized(context);
  if (employee.activatedAt) return apiFailure(context, "CONFLICT", "This employee already has a PIN. Ask an authorized manager to reset it.", 409);
  if (employee.setupExpiresAt <= now) return apiFailure(context, "EXPIRED", "The one-day setup window has expired. Ask an authorized manager to reopen it.", 410);
  if (employee.lockedUntil && employee.lockedUntil > now) return rateLimited(context);

  if (parsed.data.initialPin !== "000000") {
    const locked = await recordFailedAttempt(context, employee, "setup", now);
    return locked ? rateLimited(context) : unauthorized(context);
  }

  let account: EmployeeAccount | null = null;
  if (employee.userId) {
    account = await context.env.DB.prepare(`SELECT id, email, display_name AS displayName, role, status,
        auth_provider AS authProvider
      FROM users WHERE id = ? LIMIT 1`).bind(employee.userId).first<EmployeeAccount>();
    if (!account || account.status !== "active" || account.authProvider !== "development"
      || account.role !== roleFor(employee.classification)) return unauthorized(context);
  }

  const userId = account?.id ?? crypto.randomUUID();
  const role = roleFor(employee.classification);
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const pinSalt = toHex(salt);
  const pinHash = await deriveSecretHash(parsed.data.pin, salt, pinIterations);
  const csrfToken = randomToken();
  const token = randomToken();
  const sessionId = crypto.randomUUID();
  const issuedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + absoluteSessionMs).toISOString();
  const tokenHash = await digest(token);
  const db = context.env.DB;
  const statements = [db.prepare(`UPDATE employee_auth_credentials SET activated_at = ?, pin_salt = ?, pin_hash = ?,
      pin_iterations = ?, failed_attempts = 0, locked_until = NULL, updated_at = ?
    WHERE employee_record_id = ? AND setup_expires_at = ? AND activated_at IS NULL AND pin_hash IS NULL
      AND (failed_attempts < 5 OR (locked_until IS NOT NULL AND locked_until <= ?))
      AND (locked_until IS NULL OR locked_until <= ?)
      AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = ? AND employee.employee_id = ?
        AND employee.classification = ? AND employee.revision = ? AND employee.user_id IS ?
        AND employee.employment_status NOT IN ('resigned', 'suspended'))`)
    .bind(issuedAt, pinSalt, pinHash, pinIterations, issuedAt, employee.employeeRecordId, employee.setupExpiresAt,
      issuedAt, issuedAt, employee.employeeRecordId, employee.employeeId, employee.classification, employee.revision, employee.userId)];

  if (!account) {
    statements.push(db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at)
      SELECT ?, employee.email, employee.full_name, ?, 'active', 'development', ?, ?
      FROM employee_records employee JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
      WHERE employee.id = ? AND employee.user_id IS NULL AND employee.classification = ?
        AND credential.activated_at = ? AND credential.pin_hash = ?`)
      .bind(userId, role, issuedAt, issuedAt, employee.employeeRecordId, employee.classification, issuedAt, pinHash));
  }

  statements.push(db.prepare(`UPDATE employee_records SET user_id = ?, revision = revision + 1, updated_at = ?
    WHERE id = ? AND employee_id = ? AND classification = ? AND revision = ? AND (user_id IS NULL OR user_id = ?)
      AND EXISTS (SELECT 1 FROM employee_auth_credentials credential WHERE credential.employee_record_id = employee_records.id
        AND credential.activated_at = ? AND credential.pin_hash = ?)`)
    .bind(userId, issuedAt, employee.employeeRecordId, employee.employeeId, employee.classification, employee.revision,
      userId, issuedAt, pinHash));
  const linkIndex = statements.length - 1;

  statements.push(db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
    .bind(issuedAt, userId));
  statements.push(db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    SELECT ?, user.id, ?, ?, ?, ?, 'employee_pin'
    FROM users user JOIN employee_records employee ON employee.user_id = user.id
    JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE user.id = ? AND user.status = 'active' AND user.auth_provider = 'development'
      AND employee.id = ? AND employee.employment_status NOT IN ('resigned', 'suspended')
      AND credential.activated_at = ? AND credential.pin_hash = ?`)
    .bind(sessionId, tokenHash, csrfToken, issuedAt, expiresAt, userId, employee.employeeRecordId, issuedAt, pinHash));
  const sessionIndex = statements.length - 1;
  statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, 'employee.auth.enrolled', 'employee_record', ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM sessions WHERE id = ? AND auth_method = 'employee_pin')`)
    .bind(crypto.randomUUID(), userId, employee.employeeRecordId, context.get("requestId"), issuedAt,
      JSON.stringify({ employeeId: employee.employeeId, classification: employee.classification }),
      sessionId));

  try {
    const result = await db.batch(statements);
    const userInsertIndex = account ? null : 1;
    if (result[0]?.meta.changes !== 1
      || (userInsertIndex !== null && result[userInsertIndex]?.meta.changes !== 1)
      || result[linkIndex]?.meta.changes !== 1 || result[sessionIndex]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The employee setup changed. Ask an authorized manager to reopen it.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "The employee setup could not be completed. Ask an authorized manager to review the account.", 409);
  }

  const profile = await sessionProfile(db, { id: userId, email: account?.email ?? employee.email,
    displayName: account?.displayName ?? employee.fullName, role }, csrfToken);
  context.header("Set-Cookie", sessionCookie(token, context.req.url, absoluteSessionMs / 1000));
  context.header("Cache-Control", "no-store");
  return context.json(profile, 201);
});

employeeAuthApi.post("/employee/session", (context) => employeeSession(context, false));
employeeAuthApi.post("/protected/employee/session", (context) => employeeSession(context, true));
employeeAuthApi.post("/protected/employee/setup", protectedEmployeeSetup);

async function protectedEmployeeSetup(context: RequestContext) {
  if (!protectedEmployeePinSetupAuthorized(context.env)) return notFound(context);
  if (!sameOrigin(context)) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.env.DB) return unavailable(context);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "Employee ID, setup code and PIN details are required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The setup details are too large.", 413);
  const parsed = ProtectedEmployeePinSetupInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the employee ID, one-time setup code and PIN fields.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "setup", [issue.message]])));

  const now = new Date().toISOString();
  const providedHash = await digest(parsed.data.setupCode);
  const employee = await context.env.DB.prepare(`SELECT employee.id AS employeeRecordId, employee.employee_id AS employeeId,
      employee.user_id AS userId, employee.classification, employee.employment_status AS employmentStatus,
      employee.email, employee.full_name AS fullName, employee.revision,
      credential.setup_expires_at AS setupExpiresAt, credential.setup_token_hash AS setupTokenHash,
      credential.setup_employee_revision AS setupEmployeeRevision, credential.activated_at AS activatedAt,
      credential.pin_salt AS pinSalt, credential.pin_hash AS pinHash,
      credential.pin_iterations AS pinIterations, credential.credential_revision AS credentialRevision,
      credential.failed_attempts AS failedAttempts, credential.locked_until AS lockedUntil
    FROM employee_records employee JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE employee.employee_id = ? AND employee.is_synthetic = 0
      AND employee.classification IN ('S', 'R', 'C', 'M') LIMIT 1`)
    .bind(parsed.data.employeeId).first<PendingEmployee & {
      setupTokenHash: string | null; setupEmployeeRevision: number | null; credentialRevision: number;
    }>();
  if (!employee || employee.employmentStatus === "resigned" || employee.employmentStatus === "suspended") return unauthorized(context);
  if (employee.lockedUntil && employee.lockedUntil > now) return rateLimited(context);
  const { setupTokenHash, setupEmployeeRevision } = employee;
  if (!setupTokenHash || setupEmployeeRevision === null || !Number.isSafeInteger(setupEmployeeRevision)
    || setupEmployeeRevision <= 0 || setupEmployeeRevision !== employee.revision || employee.setupExpiresAt <= now
    || employee.activatedAt || employee.pinHash) {
    return apiFailure(context, "EXPIRED", "The one-time setup code is invalid or expired. Ask an authorized manager to open a new setup.", 410);
  }
  if (!constantTimeEqual(providedHash, setupTokenHash)) {
    const locked = await recordProtectedSetupFailure(context, { ...employee, setupTokenHash, setupEmployeeRevision }, now);
    return locked ? rateLimited(context) : unauthorized(context);
  }

  const role = roleFor(employee.classification);
  let account: EmployeeAccount | null = null;
  if (employee.userId) {
    account = await context.env.DB.prepare(`SELECT user.id, user.email, user.display_name AS displayName, user.role,
        user.status, user.auth_provider AS authProvider, user.revision, user.is_synthetic AS isSynthetic,
        recovery.verified_email_hash AS verifiedEmailHash
      FROM users user LEFT JOIN account_auth_credentials recovery ON recovery.user_id = user.id
      WHERE user.id = ? AND user.is_synthetic = 0 AND user.auth_provider = 'development' LIMIT 1`)
      .bind(employee.userId).first<EmployeeAccount>();
    if (!account || account.status !== "active" || account.email !== employee.email || account.role !== role) return unauthorized(context);
  }

  const userId = account?.id ?? crypto.randomUUID();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const pinSalt = toHex(salt);
  const pinHash = await deriveSecretHash(parsed.data.pin, salt, pinIterations);
  const operationId = crypto.randomUUID();
  const recoveryEmailHash = employee.classification === "M" ? await digest(employee.email.trim().toLowerCase()) : null;
  const db = context.env.DB;
  const statements = [db.prepare(`UPDATE employee_auth_credentials SET activated_at = ?, pin_salt = ?, pin_hash = ?,
      pin_iterations = ?, setup_token_hash = NULL, setup_employee_revision = NULL, failed_attempts = 0, locked_until = NULL,
      credential_revision = credential_revision + 1, last_operation_id = ?, updated_at = ?
    WHERE employee_record_id = ? AND credential_revision = ? AND activated_at IS NULL AND pin_hash IS NULL
      AND setup_token_hash = ? AND setup_expires_at = ? AND setup_expires_at > ? AND setup_employee_revision = ?
      AND (failed_attempts < 5 OR (locked_until IS NOT NULL AND locked_until <= ?))
      AND (locked_until IS NULL OR locked_until <= ?)
      AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = ? AND employee.employee_id = ?
        AND employee.classification = ? AND employee.is_synthetic = 0 AND employee.revision = ?
        AND employee.employment_status NOT IN ('resigned', 'suspended') AND employee.user_id IS ?)`)
    .bind(now, pinSalt, pinHash, pinIterations, operationId, now, employee.employeeRecordId, employee.credentialRevision,
      setupTokenHash, employee.setupExpiresAt, now, setupEmployeeRevision, now, now, employee.employeeRecordId,
      employee.employeeId, employee.classification, employee.revision, employee.userId)];
  let userInsertIndex: number | null = null;
  if (!account) {
    statements.push(db.prepare(`INSERT INTO users
        (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
      SELECT ?, employee.email, employee.full_name, ?, 'active', 'development', ?, ?, 0 FROM employee_records employee
      WHERE employee.id = ? AND employee.is_synthetic = 0 AND employee.revision = ? AND employee.user_id IS NULL
        AND employee.employment_status NOT IN ('resigned', 'suspended')
        AND EXISTS (SELECT 1 FROM employee_auth_credentials credential WHERE credential.employee_record_id = employee.id
          AND credential.last_operation_id = ? AND credential.activated_at = ? AND credential.pin_hash = ?)`)
      .bind(userId, role, now, now, employee.employeeRecordId, employee.revision, operationId, now, pinHash));
    userInsertIndex = statements.length - 1;
  }
  const recordUpdateIndex = statements.length;
  statements.push(db.prepare(`UPDATE employee_records SET user_id = ?, revision = revision + 1, updated_at = ?
    WHERE id = ? AND employee_id = ? AND classification = ? AND is_synthetic = 0 AND revision = ?
      AND employment_status NOT IN ('resigned', 'suspended') AND (user_id IS NULL OR user_id = ?)
      AND EXISTS (SELECT 1 FROM users user WHERE user.id = ? AND user.email = employee_records.email
        AND user.role = ? AND user.status = 'active' AND user.auth_provider = 'development' AND user.is_synthetic = 0)
      AND EXISTS (SELECT 1 FROM employee_auth_credentials credential WHERE credential.employee_record_id = employee_records.id
        AND credential.last_operation_id = ? AND credential.activated_at = ? AND credential.pin_hash = ?)`)
    .bind(userId, now, employee.employeeRecordId, employee.employeeId, employee.classification, employee.revision,
      userId, userId, role, operationId, now, pinHash));
  if (employee.classification === "M") {
    statements.push(db.prepare(`INSERT INTO account_auth_credentials (user_id, updated_at)
      SELECT ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND role = 'manager' AND is_synthetic = 0)
      ON CONFLICT(user_id) DO NOTHING`).bind(userId, now, userId));
  }
  statements.push(db.prepare(`INSERT OR IGNORE INTO protected_auth_identities
      (user_id, auth_method, is_synthetic, created_at, activated_at)
    SELECT ?, 'employee_pin', 0, ?, ? WHERE EXISTS (
      SELECT 1 FROM users user JOIN employee_records employee ON employee.user_id = user.id
      JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
      WHERE user.id = ? AND user.role = ? AND user.status = 'active' AND user.auth_provider = 'development'
        AND user.is_synthetic = 0 AND employee.id = ? AND employee.is_synthetic = 0
        AND employee.revision = ? AND credential.activated_at = ? AND credential.pin_hash = ?
        AND (employee.classification <> 'M' OR EXISTS (SELECT 1 FROM account_auth_credentials recovery
          WHERE recovery.user_id = user.id AND recovery.email_verified_at IS NOT NULL
            AND recovery.verified_email_hash = ?)))`)
    .bind(userId, now, now, userId, role, employee.employeeRecordId, employee.revision + 1, now, pinHash, recoveryEmailHash ?? ""));
  statements.push(db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
    .bind(now, userId));
  statements.push(db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, 'employee.auth.pin.enrolled', 'employee_record', ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND user_id = ?)
      AND EXISTS (SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND last_operation_id = ?
        AND activated_at = ? AND pin_hash = ?)`)
    .bind(crypto.randomUUID(), userId, employee.employeeRecordId, context.get("requestId"), now,
      JSON.stringify({ employeeId: employee.employeeId, classification: employee.classification,
        credentialRevision: employee.credentialRevision + 1 }), employee.employeeRecordId,
      employee.revision + 1, userId, employee.employeeRecordId, operationId, now, pinHash));

  let result;
  try { result = await db.batch(statements); }
  catch { return apiFailure(context, "CONFLICT", "The employee setup could not be completed. Ask an authorized manager to review the account.", 409); }
  if (result[0]?.meta.changes !== 1 || (userInsertIndex !== null && result[userInsertIndex]?.meta.changes !== 1)
    || result[recordUpdateIndex]?.meta.changes !== 1) {
    return apiFailure(context, "CONFLICT", "The employee setup changed. Ask an authorized manager to open a new setup.", 409);
  }
  const identity = await db.prepare(`SELECT 1 AS present FROM protected_auth_identities
    WHERE user_id = ? AND auth_method = 'employee_pin' AND is_synthetic = 0 AND activated_at IS NOT NULL`)
    .bind(userId).first<{ present: number }>();
  if (employee.classification !== "M" && !identity) return unavailable(context);
  context.header("Cache-Control", "no-store");
  return context.json(ProtectedEmployeePinSetupResultSchema.parse({ enrolled: true, employeeId: employee.employeeId,
    emailVerificationRequired: employee.classification === "M" && !identity }));
}

async function employeeSession(context: RequestContext, protectedIdentity: boolean) {
  if (protectedIdentity ? !protectedExecutionEnabled(context) : !isLocalDevelopment(context)) return notFound(context);
  if (!sameOrigin(context)) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.env.DB) return unavailable(context);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "Employee ID and PIN are required.", 400);
  }

  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The sign-in details are too large.", 413);
  const parsed = EmployeePinLoginInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Enter an employee ID and a six-digit PIN.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "login", [issue.message]])));

  const identityScope = protectedIdentity
    ? `user.is_synthetic = 0 AND EXISTS (SELECT 1 FROM protected_auth_identities identity
        WHERE identity.user_id = user.id AND identity.auth_method = 'employee_pin'
          AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)`
    : "user.is_synthetic = 1";
  const now = new Date().toISOString();
  const employee = await context.env.DB.prepare(`SELECT employee.id AS employeeRecordId, employee.employee_id AS employeeId,
      employee.user_id AS userId, employee.classification, employee.employment_status AS employmentStatus,
      employee.email, employee.full_name AS fullName, employee.revision,
      credential.setup_expires_at AS setupExpiresAt, credential.activated_at AS activatedAt,
      credential.pin_salt AS pinSalt, credential.pin_hash AS pinHash,
      credential.pin_iterations AS pinIterations, credential.failed_attempts AS failedAttempts,
      credential.locked_until AS lockedUntil
    FROM employee_records employee
    JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE employee.employee_id = ? AND employee.classification IN ('S', 'R', 'C', 'M')
      AND employee.user_id IN (SELECT user.id FROM users user WHERE user.auth_provider = 'development' AND ${identityScope})
    LIMIT 1`).bind(parsed.data.employeeId).first<PendingEmployee>();
  if (!employee || employee.employmentStatus === "resigned" || employee.employmentStatus === "suspended"
    || !employee.activatedAt || !employee.userId || !employee.pinSalt || !employee.pinHash || !employee.pinIterations) {
    return unauthorized(context);
  }
  if (employee.lockedUntil && employee.lockedUntil > now) return rateLimited(context);
  const account = await context.env.DB.prepare(`SELECT user.id, user.email, user.display_name AS displayName, user.role,
      user.status, user.auth_provider AS authProvider, user.revision, user.is_synthetic AS isSynthetic,
      recovery.verified_email_hash AS verifiedEmailHash
    FROM users user LEFT JOIN account_auth_credentials recovery ON recovery.user_id = user.id
    WHERE user.id = ? AND user.status = 'active' AND user.auth_provider = 'development'
      AND ${identityScope} LIMIT 1`)
    .bind(employee.userId).first<EmployeeAccount>();
  if (!account || account.revision === undefined || account.role !== roleFor(employee.classification)) return unauthorized(context);
  let verifiedManagerEmailHash: string | null = null;
  if (protectedIdentity) {
    if (account.isSynthetic !== 0) return unauthorized(context);
    if (employee.classification === "M") {
      const currentEmailHash = await digest(account.email.trim().toLowerCase());
      if (!account.verifiedEmailHash || !constantTimeEqual(currentEmailHash, account.verifiedEmailHash)) return unauthorized(context);
      verifiedManagerEmailHash = account.verifiedEmailHash;
    }
  }

  const calculatedHash = await deriveSecretHash(parsed.data.pin, fromHex(employee.pinSalt), employee.pinIterations);
  if (!constantTimeEqual(calculatedHash, employee.pinHash)) {
    const locked = await recordFailedAttempt(context, employee, "login", now, protectedIdentity);
    return locked ? rateLimited(context) : unauthorized(context);
  }

  const issuedAt = now;
  const expiresAt = new Date(Date.parse(now) + absoluteSessionMs).toISOString();
  const token = randomToken();
  const csrfToken = randomToken();
  const tokenHash = await digest(token);
  const sessionId = crypto.randomUUID();
  const absoluteCutoff = new Date(Date.parse(now) - absoluteSessionMs).toISOString();
  const idleCutoff = new Date(Date.parse(now) - idleSessionMs).toISOString();
  const db = context.env.DB;
  const accountIdentityGuard = `EXISTS (SELECT 1 FROM users user WHERE user.id = employee.user_id
    AND user.auth_provider = 'development' AND ${identityScope})`;
  const managerRecoveryGuard = protectedIdentity
    ? `AND (employee.classification <> 'M' OR EXISTS (SELECT 1 FROM account_auth_credentials recovery
        WHERE recovery.user_id = user.id AND recovery.email_verified_at IS NOT NULL
          AND recovery.verified_email_hash = ?))`
    : "";
  const statements = [db.prepare(`UPDATE employee_auth_credentials SET failed_attempts = 0, locked_until = NULL, updated_at = ?
    WHERE employee_record_id = ? AND activated_at = ? AND pin_salt = ? AND pin_hash = ?
      AND (locked_until IS NULL OR locked_until <= ?)
      AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = ? AND employee.user_id = ?
        AND employee.revision = ? AND employee.classification = ?
        AND employee.employment_status NOT IN ('resigned', 'suspended') AND ${accountIdentityGuard})`)
    .bind(issuedAt, employee.employeeRecordId, employee.activatedAt, employee.pinSalt, employee.pinHash, issuedAt,
      employee.employeeRecordId, employee.userId, employee.revision, employee.classification),
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    SELECT ?, user.id, ?, ?, ?, ?, 'employee_pin'
    FROM users user JOIN employee_records employee ON employee.user_id = user.id
    JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE user.id = ? AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.role = ? AND user.revision = ? AND ${identityScope}
      AND employee.id = ? AND employee.revision = ? AND employee.classification = ?
      AND employee.employment_status NOT IN ('resigned', 'suspended')
      AND credential.activated_at = ? AND credential.pin_salt = ? AND credential.pin_hash = ?
      ${managerRecoveryGuard}
      AND (credential.locked_until IS NULL OR credential.locked_until <= ?)
      AND (SELECT count(*) FROM sessions session WHERE session.user_id = user.id
        AND session.revoked_at IS NULL AND session.expires_at > ? AND session.issued_at > ?
        AND COALESCE(session.last_seen_at, session.issued_at) > ?) < ?`)
    .bind(sessionId, tokenHash, csrfToken, issuedAt, expiresAt, employee.userId, account.role, account.revision,
      employee.employeeRecordId, employee.revision, employee.classification, employee.activatedAt, employee.pinSalt,
      employee.pinHash, ...(protectedIdentity ? [verifiedManagerEmailHash ?? ""] : []),
      issuedAt, issuedAt, absoluteCutoff, idleCutoff, sessionLimit),
  db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, 'employee.auth.session.created', 'employee_record', ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM sessions WHERE id = ? AND auth_method = 'employee_pin')`)
    .bind(crypto.randomUUID(), employee.userId, employee.employeeRecordId, context.get("requestId"), issuedAt,
      JSON.stringify({ employeeId: employee.employeeId }), sessionId)];

  try {
    const result = await db.batch(statements);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
      const active = await db.prepare(`SELECT count(*) AS total FROM sessions WHERE user_id = ? AND revoked_at IS NULL
        AND expires_at > ? AND issued_at > ? AND COALESCE(last_seen_at, issued_at) > ?`)
        .bind(employee.userId, issuedAt, absoluteCutoff, idleCutoff).first<{ total: number }>();
      return active && active.total >= sessionLimit ? rateLimited(context) : unauthorized(context);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("employee_active_session_limit")) return rateLimited(context);
    return unavailable(context);
  }

  const profile = await sessionProfile(db, { id: account.id, email: account.email, displayName: account.displayName, role: account.role }, csrfToken);
  context.header("Set-Cookie", sessionCookie(token, context.req.url, absoluteSessionMs / 1000));
  context.header("Cache-Control", "no-store");
  return context.json(profile, 201);
}

async function recordFailedAttempt(
  context: RequestContext, employee: PendingEmployee, phase: "setup" | "login", now: string, protectedIdentity = false,
) {
  const cooldownUntil = new Date(Date.parse(now) + cooldownMs).toISOString();
  const setup = phase === "setup";
  const statement = setup
    ? context.env.DB!.prepare(`UPDATE employee_auth_credentials SET
        failed_attempts = CASE WHEN (locked_until IS NOT NULL AND locked_until <= ?) OR failed_attempts >= 5 THEN 1
          WHEN failed_attempts >= 4 THEN 5 ELSE failed_attempts + 1 END,
        locked_until = CASE WHEN (locked_until IS NOT NULL AND locked_until <= ?) OR failed_attempts >= 5 THEN NULL
          WHEN failed_attempts >= 4 THEN ? ELSE NULL END,
        updated_at = ? WHERE employee_record_id = ? AND activated_at IS NULL AND pin_hash IS NULL
          AND setup_expires_at = ? AND (locked_until IS NULL OR locked_until <= ?)`)
      .bind(now, now, cooldownUntil, now, employee.employeeRecordId, employee.setupExpiresAt, now)
    : context.env.DB!.prepare(`UPDATE employee_auth_credentials SET
        failed_attempts = CASE WHEN (locked_until IS NOT NULL AND locked_until <= ?) OR failed_attempts >= 5 THEN 1
          WHEN failed_attempts >= 4 THEN 5 ELSE failed_attempts + 1 END,
        locked_until = CASE WHEN (locked_until IS NOT NULL AND locked_until <= ?) OR failed_attempts >= 5 THEN NULL
          WHEN failed_attempts >= 4 THEN ? ELSE NULL END,
        updated_at = ? WHERE employee_record_id = ? AND activated_at = ? AND pin_salt = ? AND pin_hash = ?
          AND (locked_until IS NULL OR locked_until <= ?)
          ${protectedIdentity ? `AND EXISTS (SELECT 1 FROM employee_records employee JOIN users user ON user.id = employee.user_id
            JOIN protected_auth_identities identity ON identity.user_id = user.id
            WHERE employee.id = employee_auth_credentials.employee_record_id AND user.status = 'active'
              AND user.is_synthetic = 0 AND user.auth_provider = 'development' AND identity.auth_method = 'employee_pin'
              AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)` : ""}`)
      .bind(now, now, cooldownUntil, now, employee.employeeRecordId, employee.activatedAt, employee.pinSalt, employee.pinHash, now);

  await context.env.DB!.batch([
    statement,
    context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, NULL, 'employee.auth.attempt.failed', 'employee_record', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND updated_at = ?)`)
      .bind(crypto.randomUUID(), employee.employeeRecordId, context.get("requestId"), now, JSON.stringify({ phase }), employee.employeeRecordId, now),
  ]);
  const result = await context.env.DB!.prepare("SELECT locked_until AS lockedUntil FROM employee_auth_credentials WHERE employee_record_id = ?")
    .bind(employee.employeeRecordId).first<{ lockedUntil: string | null }>();
  return Boolean(result?.lockedUntil && result.lockedUntil > now);
}

async function recordProtectedSetupFailure(
  context: RequestContext,
  employee: PendingEmployee & { setupTokenHash: string; setupEmployeeRevision: number; credentialRevision: number },
  now: string,
) {
  const cooldownUntil = new Date(Date.parse(now) + cooldownMs).toISOString();
  await context.env.DB!.batch([
    context.env.DB!.prepare(`UPDATE employee_auth_credentials SET
        failed_attempts = CASE WHEN (locked_until IS NOT NULL AND locked_until <= ?) OR failed_attempts >= 5 THEN 1
          WHEN failed_attempts >= 4 THEN 5 ELSE failed_attempts + 1 END,
        locked_until = CASE WHEN (locked_until IS NOT NULL AND locked_until <= ?) OR failed_attempts >= 5 THEN NULL
          WHEN failed_attempts >= 4 THEN ? ELSE NULL END,
        updated_at = ? WHERE employee_record_id = ? AND credential_revision = ? AND setup_token_hash = ?
          AND setup_employee_revision = ? AND setup_expires_at = ? AND setup_expires_at > ?
          AND activated_at IS NULL AND pin_hash IS NULL AND (locked_until IS NULL OR locked_until <= ?)
          AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = employee_auth_credentials.employee_record_id
            AND employee.is_synthetic = 0 AND employee.revision = ?
            AND employee.employment_status NOT IN ('resigned', 'suspended'))`)
      .bind(now, now, cooldownUntil, now, employee.employeeRecordId, employee.credentialRevision,
        employee.setupTokenHash, employee.setupEmployeeRevision, employee.setupExpiresAt, now, now,
        employee.setupEmployeeRevision),
    context.env.DB!.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, NULL, 'employee.auth.attempt.failed', 'employee_record', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM employee_auth_credentials credential JOIN employee_records employee
        ON employee.id = credential.employee_record_id WHERE credential.employee_record_id = ?
        AND credential.updated_at = ? AND employee.is_synthetic = 0)`)
      .bind(crypto.randomUUID(), employee.employeeRecordId, context.get("requestId"), now,
        JSON.stringify({ phase: "protected_pin_setup" }), employee.employeeRecordId, now),
  ]);
  const result = await context.env.DB!.prepare(`SELECT locked_until AS lockedUntil FROM employee_auth_credentials
    WHERE employee_record_id = ? AND setup_token_hash = ?`)
    .bind(employee.employeeRecordId, employee.setupTokenHash).first<{ lockedUntil: string | null }>();
  return Boolean(result?.lockedUntil && result.lockedUntil > now);
}

export async function deriveSecretHash(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, 256);
  return toHex(new Uint8Array(bits));
}

function roleFor(classification: PendingEmployee["classification"]): EmployeeAccount["role"] {
  return classification === "M" ? "manager" : "staff";
}

export function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function fromHex(value: string) {
  const bytes = new Uint8Array(new ArrayBuffer(value.length / 2));
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}

function unauthorized(context: RequestContext) {
  return apiFailure(context, "UNAUTHORIZED", "The employee ID or PIN could not be verified.", 401);
}

function rateLimited(context: RequestContext) {
  return apiFailure(context, "RATE_LIMITED", "Wait five minutes before trying again, or ask an authorized manager for help.", 429);
}

function notFound(context: RequestContext) {
  return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
}

function unavailable(context: RequestContext) {
  return apiFailure(context, "SERVICE_UNAVAILABLE", "The employee identity store is temporarily unavailable.", 503);
}
