import {
  productionOperationAuthorized,
  isolatedTestOperationAuthorized,
  protectedAuthRuntimeEnabled,
  evaluateRuntimePolicy,
  systemNotificationLiveDeliveryAuthorized,
  protectedEmployeePhotoWriteAuthorized,
  protectedEmployeePinSetupAuthorized,
  type RuntimeEnvironment,
} from "./environment-policy";

export const MODULE_REGISTRY = [
  { id: "public_website", title: "Public website", dependencies: [], configurationRequirements: ["business_profile", "published_pages", "approved_media"], activationFlag: "PRODUCTION_PUBLIC_CONTENT_ENABLED", scope: "operation" },
  { id: "identity", title: "Protected identity", dependencies: [], configurationRequirements: ["verified_owner_identity", "security_review"], activationFlag: "PROTECTED_AUTH_ENABLED", scope: "owner" },
  { id: "cms", title: "Owner CMS", dependencies: ["identity"], configurationRequirements: ["revisioned_settings", "owner_capabilities"], activationFlag: "PROTECTED_CMS_ENABLED", scope: "owner" },
  { id: "employees", title: "Employees", dependencies: ["identity"], configurationRequirements: ["employee_roster", "role_capabilities", "private_employee_photo_storage", "employee_photo_policy"], activationFlag: "PROTECTED_EMPLOYEE_ROSTER_ENABLED", scope: "owner",
    authorizationRequirements: [
      { capability: "employees:read", roles: ["owner", "manager"], activationFlag: "PROTECTED_EMPLOYEE_ROSTER_ENABLED", scope: "owner", accessBoundary: "Protected identity, role capability, and manager supervisor scope." },
      { capability: "employees:write", roles: ["owner", "manager"], activationFlag: "PROTECTED_EMPLOYEE_ROSTER_ENABLED", scope: "owner", accessBoundary: "Protected identity, role capability, and manager supervisor scope; manager cannot assign owner or manager classification." },
      { capability: "employees:write", roles: ["owner", "manager"], activationFlag: "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", scope: "owner", accessBoundary: "One-use PIN enrollment is an owner-approved configuration action on actual employee records; manager scope, one-time code, revision guard, audit, and manager email verification remain enforced." },
      { capability: "employees:write", roles: ["owner", "manager"], activationFlag: "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED", accessBoundary: "Private media only; active employee scope and per-upload consent required. Production also requires approved privacy policy and operational authorization." },
      { capability: "privacy:write", roles: ["owner"], activationFlag: "PROTECTED_PRIVACY_ENABLED", accessBoundary: "Owner-only photo disposition after retention eligibility; production requires privacy approval and operational authorization." },
    ] },
  { id: "reservations", title: "Reservations", dependencies: ["cms", "public_website"], configurationRequirements: ["reservation_policy", "capacity", "operational_safety_control"], activationFlag: "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", scope: "operation" },
  { id: "floor_operations", title: "Floor operations", dependencies: ["employees", "cms"], configurationRequirements: ["zones", "tables", "table_combinations"], activationFlag: "PROTECTED_ZONE_LAYOUT_ENABLED", scope: "operation",
    authorizationRequirements: [{ capability: "tables:clean", roles: ["owner", "manager", "staff"], activationFlag: "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED", accessBoundary: "Actual table cleaning transitions require a protected identity, table-clean capability, an active floor module, current revision, and audit record." }] },
  { id: "service_day", title: "Service day", dependencies: ["floor_operations"], configurationRequirements: ["service_day_policy", "bangkok_timezone", "role_capabilities", "operational_safety_control"], activationFlag: "PROTECTED_SERVICE_DAYS_ENABLED", scope: "operation",
    authorizationRequirements: [{ capability: "service-days:manage", roles: ["owner", "manager"], activationFlag: "PROTECTED_SERVICE_DAYS_ENABLED", accessBoundary: "Separate actual-service-day records; owner or manager capability; production operation requires the operational lifecycle and release authorization." }] },
  { id: "guest_ordering", title: "Guest ordering", dependencies: ["floor_operations", "service_day", "public_website"], configurationRequirements: ["occupied_table_qr", "published_menu", "device_limit", "operational_safety_control"], activationFlag: "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", scope: "operation" },
  { id: "staff_ordering", title: "Staff ordering", dependencies: ["floor_operations", "service_day"], configurationRequirements: ["published_menu", "staff_ordering_roles", "operational_safety_control"], activationFlag: "PROTECTED_STAFF_ORDERING_ENABLED", scope: "operation",
    authorizationRequirements: [{ capability: "dining:write", roles: ["owner", "manager", "staff"], activationFlag: "PROTECTED_STAFF_ORDERING_ENABLED", accessBoundary: "Protected identity and capability checks; staff access is classification R. Production also requires operational authorization." }] },
  { id: "kitchen", title: "Kitchen", dependencies: ["staff_ordering"], configurationRequirements: ["food_stations"], activationFlag: "PROTECTED_ACTUAL_KITCHEN_ENABLED", scope: "operation" },
  { id: "beverages", title: "Beverages", dependencies: ["staff_ordering"], configurationRequirements: ["beverage_stations"], activationFlag: "PROTECTED_ACTUAL_KITCHEN_ENABLED", scope: "operation" },
  { id: "fulfillment", title: "Fulfillment and cleaning", dependencies: ["floor_operations", "kitchen", "service_day"], configurationRequirements: ["fulfillment_roles"], activationFlag: "PROTECTED_ACTUAL_FULFILLMENT_ENABLED", scope: "operation" },
  { id: "billing", title: "Billing and settlement", dependencies: ["identity", "staff_ordering", "service_day"], configurationRequirements: ["payment_policy", "receipt_identity", "settlement_ledger"], activationFlag: null, scope: "operation" },
  { id: "evidence", title: "Payment evidence", dependencies: ["billing", "identity"], configurationRequirements: ["evidence_retention_policy", "private_media"], activationFlag: null, scope: "operation" },
  { id: "marketing", title: "Marketing", dependencies: ["cms"], configurationRequirements: ["campaign_policy", "approved_media"], activationFlag: null, scope: "operation" },
  { id: "business_intelligence", title: "Business intelligence", dependencies: ["billing", "service_day"], configurationRequirements: ["settlement_ledger", "reporting_preferences"], activationFlag: "PROTECTED_ACTUAL_REPORTING_ENABLED", scope: "operation" },
  { id: "notifications", title: "Notifications", dependencies: ["identity"], configurationRequirements: ["provider_secret", "approved_recipient", "application_base_url"], activationFlag: "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED", scope: "operation" },
  { id: "privacy", title: "Privacy", dependencies: ["identity"], configurationRequirements: ["approved_notice", "retention_policy", "legal_holds", "role_capabilities"], activationFlag: "PROTECTED_PRIVACY_ENABLED", scope: "operation",
    authorizationRequirements: [
      { capability: "privacy:read", roles: ["owner", "manager"], activationFlag: "PROTECTED_PRIVACY_ENABLED", accessBoundary: "Owner or manager can read protected privacy status; object-level provenance and record scope remain enforced." },
      { capability: "privacy:write", roles: ["owner"], activationFlag: "PROTECTED_PRIVACY_ENABLED", accessBoundary: "Owner-only privacy mutations and employee-photo disposition; retention, legal-hold, and provenance guards remain enforced." },
    ] },
  { id: "recovery", title: "Backup and recovery", dependencies: ["service_day", "billing"], configurationRequirements: ["backup_binding", "provider_restore_evidence"], activationFlag: null, scope: "provider" },
] as const;

export type ModuleId = typeof MODULE_REGISTRY[number]["id"];
export type ModuleState = "enabled" | "disabled" | "blocked" | "not_configurable";
export type ModuleImplementationAvailability = "source_present" | "partial" | "not_started" | "unassessed";
export type ModuleQualification = "unverified";
export type ConfigurationReadinessStatus = "missing" | "configured" | "invalid" | "pending_verification" | "verified" | "approved" | "externally_blocked";
export type ConfigurationReadinessCategories = Readonly<Record<string, { status: ConfigurationReadinessStatus }>>;

const REQUIREMENT_READINESS_CATEGORY: Readonly<Record<string, string>> = {
  business_profile: "business-identity",
  published_pages: "brand-media-website",
  approved_media: "brand-media-website",
  verified_owner_identity: "identity-security-access",
  security_review: "identity-security-access",
  revisioned_settings: "dashboards-ipad-cms",
  owner_capabilities: "role-capabilities",
  employee_roster: "employee-roster",
  role_capabilities: "role-capabilities",
  employee_photo_policy: "privacy-lifecycle",
  reservation_policy: "reservations-events",
  capacity: "zones-tables-dining",
  zones: "zones-tables-dining",
  tables: "zones-tables-dining",
  table_combinations: "zones-tables-dining",
  occupied_table_qr: "qr-orders-service",
  published_menu: "qr-orders-service",
  device_limit: "qr-orders-service",
  food_stations: "preparation-delivery-cleaning",
  beverage_stations: "preparation-delivery-cleaning",
  fulfillment_roles: "fulfillment-roles",
  staff_ordering_roles: "staff-ordering-roles",
  payment_policy: "billing-settlement-evidence",
  receipt_identity: "billing-settlement-evidence",
  evidence_retention_policy: "privacy-lifecycle",
  campaign_policy: "marketing-bi",
  approved_notice: "privacy-lifecycle",
  retention_policy: "privacy-lifecycle",
  legal_holds: "privacy-lifecycle",
};

const MODULE_IMPLEMENTATION: Record<ModuleId, { availability: ModuleImplementationAvailability; evidence: string[] }> = {
  public_website: { availability: "source_present", evidence: ["src/modules/public-api.ts", "apps/web/src/App.tsx"] },
  identity: { availability: "partial", evidence: ["src/modules/credential-auth.ts", "src/modules/auth.ts"] },
  cms: { availability: "source_present", evidence: ["src/modules/admin-api.ts", "src/modules/menu-admin.ts", "apps/admin/src/AdminApp.tsx"] },
  employees: { availability: "partial", evidence: ["src/modules/employees-admin.ts", "src/modules/employee-auth.ts"] },
  reservations: { availability: "source_present", evidence: ["src/modules/reservations.ts", "apps/admin/src/ReservationManagement.tsx"] },
  floor_operations: { availability: "partial", evidence: ["src/modules/zone-layout.ts", "src/modules/service-requests.ts"] },
  guest_ordering: { availability: "source_present", evidence: ["src/modules/guest-ordering.ts", "src/modules/orders.ts", "apps/web/src/OrderPage.tsx"] },
  staff_ordering: { availability: "source_present", evidence: ["src/modules/orders.ts", "src/modules/guest-ordering.ts"] },
  kitchen: { availability: "source_present", evidence: ["src/modules/kitchen-api.ts", "apps/staff/src/KitchenDisplay.tsx"] },
  beverages: { availability: "source_present", evidence: ["src/modules/kitchen-api.ts", "apps/staff/src/KitchenDisplay.tsx"] },
  fulfillment: { availability: "source_present", evidence: ["src/modules/fulfillment-api.ts", "apps/staff/src/FoodFulfillment.tsx"] },
  service_day: { availability: "source_present", evidence: ["src/modules/service-days.ts", "apps/staff/src/ServiceDayDesk.tsx"] },
  billing: { availability: "partial", evidence: ["src/modules/billing.ts", "src/modules/bill-split.ts", "src/modules/bill-refund.ts"] },
  evidence: { availability: "partial", evidence: ["src/modules/payment-evidence.ts", "migrations/0040_payment_evidence.sql"] },
  marketing: { availability: "partial", evidence: ["src/modules/marketing-campaigns.ts", "src/modules/marketing-vouchers.ts"] },
  business_intelligence: { availability: "source_present", evidence: ["src/modules/analytics-reports.ts", "src/modules/admin-reports.ts"] },
  notifications: { availability: "partial", evidence: ["src/modules/system-notifications.ts", "src/providers/notification-adapters.ts"] },
  privacy: { availability: "partial", evidence: ["src/modules/privacy.ts", "src/modules/employees-admin.ts"] },
  recovery: { availability: "partial", evidence: ["scripts/verify-local-recovery.py", "src/modules/service-days.ts"] },
};

export function validateModuleActivation(enabledIds: readonly string[], readyRequirements?: ReadonlySet<string>) {
  const enabledSet = new Set(enabledIds);
  const definitions = new Map<string, (typeof MODULE_REGISTRY)[number]>(MODULE_REGISTRY.map((module) => [module.id, module]));
  const problems: string[] = [];
  for (const duplicate of new Set(enabledIds.filter((id, index) => enabledIds.indexOf(id) !== index))) {
    problems.push(`module.activation_duplicated:${duplicate}`);
  }
  for (const id of enabledSet) {
    const module = definitions.get(id);
    if (!module) {
      problems.push(`module.unknown:${id}`);
      continue;
    }
    if (!module.activationFlag) problems.push(`module.activation_not_configurable:${id}`);
    for (const dependency of module.dependencies) {
      if (!enabledSet.has(dependency)) problems.push(`module.dependency_missing:${id}:${dependency}`);
    }
    if (readyRequirements) {
      for (const requirement of module.configurationRequirements) {
        if (!readyRequirements.has(requirement)) problems.push(`module.configuration_missing:${id}:${requirement}`);
      }
    }
  }
  problems.push(...moduleRegistryCycles());
  return { valid: problems.length === 0, problems };
}

export function moduleRegistryCycles(): string[] {
  const definitions = new Map<string, (typeof MODULE_REGISTRY)[number]>(MODULE_REGISTRY.map((module) => [module.id, module]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const cycles = new Set<string>();
  const visit = (id: string) => {
    if (visiting.has(id)) { cycles.add(id); return; }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of definitions.get(id)?.dependencies ?? []) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of definitions.keys()) visit(id);
  return [...cycles].map((id) => `module.dependency_cycle:${id}`);
}

/** True only when a module and every recursively declared prerequisite have explicit runtime requests. */
export function moduleActivationRequestedWithDependencies(env: RuntimeEnvironment, id: ModuleId): boolean {
  const definitions = new Map<string, (typeof MODULE_REGISTRY)[number]>(MODULE_REGISTRY.map((module) => [module.id, module]));
  const visiting = new Set<string>();
  const requested = (moduleId: string): boolean => {
    const module = definitions.get(moduleId);
    if (!module || visiting.has(moduleId) || module.activationFlag === null
      || env[module.activationFlag as keyof RuntimeEnvironment] !== "true") return false;
    visiting.add(moduleId);
    const dependenciesRequested = module.dependencies.every(requested);
    visiting.delete(moduleId);
    return dependenciesRequested;
  };
  return requested(id);
}

export function runtimeModules(env: RuntimeEnvironment, executionMode: "worker" | "isolated_test" = env.APP_ENV === "test" ? "isolated_test" : "worker",
  operationalEmergencyConfigured = env.APP_ENV === "development", suspendedModules: readonly string[] = [],
  configurationReadiness: ConfigurationReadinessCategories = {}) {
  const policy = evaluateRuntimePolicy(env, { executionMode });
  const cyclicModules = new Set(moduleRegistryCycles().map((issue) => issue.slice("module.dependency_cycle:".length)));
  const readinessAvailable = Object.keys(configurationReadiness).length > 0;
  const activation = new Map<string, { requested: boolean; authorized: boolean; blocker: string | null }>();
  for (const module of MODULE_REGISTRY) {
    const requested = module.id === "public_website"
      ? env.APP_ENV === "development" || (env.APP_ENV === "test"
        ? env.TEST_PUBLIC_CONTENT_ENABLED === "true"
        : env.APP_ENV === "production" && env.PRODUCTION_PUBLIC_CONTENT_ENABLED === "true")
      : module.activationFlag !== null && env[module.activationFlag as keyof RuntimeEnvironment] === "true";
    const authorized = module.activationFlag !== null && (module.id === "public_website"
      ? policy.publicContentAuthorized
      : module.scope === "owner"
        ? protectedAuthRuntimeEnabled(env)
        : module.scope === "operation"
          ? productionOperationAuthorized(env)
            || env.APP_ENV === "development"
            || (env.APP_ENV === "staging" && protectedAuthRuntimeEnabled(env))
            || (env.APP_ENV === "test" && isolatedTestOperationAuthorized(env))
          : false);
    const blocker = module.activationFlag === null ? "activation_control_not_configured"
      : !authorized ? `activation.${module.scope}_gate` : null;
    activation.set(module.id, { requested, authorized, blocker });
  }
  const effectiveModules = new Set<string>();
  return MODULE_REGISTRY.map((module) => {
    const implementation = MODULE_IMPLEMENTATION[module.id];
    const gate = activation.get(module.id);
    const requirements: readonly string[] = module.configurationRequirements;
    const blockers: string[] = module.dependencies.filter((dependency) => !effectiveModules.has(dependency));
    if (cyclicModules.has(module.id)) blockers.push(`module.dependency_cycle:${module.id}`);
    const configurationStatuses = readinessAvailable ? requirements.map((requirement) => ({
      requirement,
      status: requirementReadiness(requirement, policy, configurationReadiness, operationalEmergencyConfigured),
    })) : [];
    for (const item of configurationStatuses) if (!["configured", "verified", "approved"].includes(item.status)) {
      blockers.push(`configuration.${item.requirement}:${item.status}`);
    }
    if (!policy.bindings.database) blockers.push("binding.database_missing");
    if (requirements.includes("approved_media") && !policy.bindings.publicMedia) {
      blockers.push("binding.public_media_missing");
    }
    if (requirements.includes("private_media") && !policy.bindings.privateMedia) {
      blockers.push("binding.private_media_missing");
    }
    if (requirements.includes("backup_binding") && !policy.bindings.backups) {
      blockers.push("binding.backups_missing");
    }
    if (requirements.includes("operational_safety_control") && !operationalEmergencyConfigured) {
      blockers.push("configuration.operational_safety_control_missing");
    }
    if (suspendedModules.includes(module.id)) blockers.push("safety.emergency_suspension");
    if (gate?.requested && implementation.availability !== "source_present") {
      blockers.push(`implementation.${implementation.availability}`);
    }
    if (module.id === "notifications" && gate?.requested) {
      if (env.APP_ENV === "production" && !env.SYSTEM_NOTIFICATION_RECIPIENT?.trim()) blockers.push("configuration.approved_recipient_missing");
      if (env.APP_ENV === "production" && !env.RESEND_API_KEY?.trim()) blockers.push("configuration.provider_secret_missing");
      if (env.APP_ENV === "production" && !env.NONNA_APPLICATION_BASE_URL?.trim()) blockers.push("configuration.application_base_url_missing");
      if (env.APP_ENV === "production" && !systemNotificationLiveDeliveryAuthorized(env)) blockers.push("provider.live_delivery_not_authorized");
    }
    if (gate?.blocker) {
      if (gate.blocker === "activation_control_not_configured") blockers.push(gate.blocker);
      else blockers.unshift(gate.blocker);
    }
    const state: ModuleState = !module.activationFlag
      ? "not_configurable"
      : !gate?.requested ? "disabled"
      : blockers.length ? "blocked" : "enabled";
    if (state === "enabled") effectiveModules.add(module.id);
    const authorizationRequirements = ("authorizationRequirements" in module ? module.authorizationRequirements : []).map((requirement) => {
      const requested = env[requirement.activationFlag as keyof RuntimeEnvironment] === "true";
      const blockers: string[] = [];
      if (requested && requirement.activationFlag === "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED"
        && !protectedEmployeePinSetupAuthorized(env)) blockers.push("activation.employee_pin_setup_blocked");
      if (requested && requirement.activationFlag === "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED"
        && !protectedEmployeePhotoWriteAuthorized(env)) blockers.push("activation.employee_photo_write_blocked");
      if (requested && requirement.capability === "privacy:write" && policy.environment === "production"
        && env.PRIVACY_POLICY_APPROVED !== "true") blockers.push("activation.privacy_policy_not_approved");
      else if (requested && requirement.activationFlag === "PROTECTED_PRIVACY_ENABLED"
        && policy.environment === "production" && !productionOperationAuthorized(env)) blockers.push("activation.operation_gate");
      else if (requested && ("scope" in requirement ? requirement.scope : module.scope) === "owner" && !protectedAuthRuntimeEnabled(env)) blockers.push("activation.identity_gate");
      else if (requested && ("scope" in requirement ? requirement.scope : module.scope) === "operation" && !(productionOperationAuthorized(env)
        || env.APP_ENV === "development" || (env.APP_ENV === "staging" && protectedAuthRuntimeEnabled(env))
        || (env.APP_ENV === "test" && isolatedTestOperationAuthorized(env)))) {
        blockers.push("activation.operation_gate");
      }
      const needsCapabilityEvidence = requirements.some((item) =>
        String(item) === "owner_capabilities" || String(item) === "role_capabilities");
      if (requested && readinessAvailable && needsCapabilityEvidence) {
        const capabilityStatus = configurationReadiness["role-capabilities"]?.status;
        if (capabilityStatus && !["configured", "verified", "approved"].includes(capabilityStatus)) {
          blockers.push(`configuration.role_capabilities:${capabilityStatus}`);
        }
      }
      if (requested && requirement.activationFlag === "PROTECTED_STAFF_ORDERING_ENABLED" && readinessAvailable) {
        const staffStatus = configurationReadiness["staff-ordering-roles"]?.status;
        if (staffStatus && !["configured", "verified", "approved"].includes(staffStatus)) {
          blockers.push(`configuration.staff_ordering_roles:${staffStatus}`);
        }
      }
      if (requested && requirement.activationFlag === "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED"
        && !policy.bindings.privateMedia) blockers.push("binding.private_media_missing");
      return { capability: requirement.capability, roles: [...requirement.roles], activationFlag: requirement.activationFlag,
        accessBoundary: requirement.accessBoundary, status: !requested ? "disabled" as const : blockers.length ? "blocked" as const : "authorized" as const, blockers };
    });
    return {
      id: module.id,
      title: module.title,
      state,
      implementationAvailability: implementation.availability,
      implementationEvidence: [...implementation.evidence],
      qualification: "unverified" satisfies ModuleQualification,
      activation: {
        requested: gate?.requested ?? false,
        authorized: gate?.authorized ?? false,
        effective: state === "enabled",
      },
      dependencies: [...module.dependencies],
      configurationRequirements: [...module.configurationRequirements],
      blockers,
      configurationReadiness: configurationStatuses,
      authorizationRequirements,
    };
  });
}

function requirementReadiness(
  requirement: string,
  policy: ReturnType<typeof evaluateRuntimePolicy>,
  categories: ConfigurationReadinessCategories,
  operationalEmergencyConfigured: boolean,
): ConfigurationReadinessStatus {
  if (requirement === "operational_safety_control") return operationalEmergencyConfigured ? "configured" : "missing";
  if (requirement === "private_media") return policy.bindings.privateMedia ? "configured" : "missing";
  if (requirement === "private_employee_photo_storage") return policy.bindings.privateMedia ? "configured" : "missing";
  if (requirement === "service_day_policy") return "configured";
  if (requirement === "legal_holds") return policy.bindings.database ? "configured" : "missing";
  if (requirement === "backup_binding") return policy.bindings.backups ? "configured" : "missing";
  if (requirement === "provider_restore_evidence") return "externally_blocked";
  if (requirement === "bangkok_timezone") return "configured";
  if (requirement === "provider_secret") return policy.secrets.resendApiKeyConfigured && policy.secrets.resendReplyToConfigured ? "configured" : "missing";
  if (requirement === "approved_recipient") return policy.secrets.systemNotificationRecipientConfigured ? "configured" : "missing";
  if (requirement === "application_base_url") return policy.providers.systemNotifications.applicationBaseUrlConfigured ? "configured" : "missing";
  const category = REQUIREMENT_READINESS_CATEGORY[requirement];
  const status = category ? categories[category]?.status ?? "missing" : "externally_blocked";
  if (requirement === "business_profile" && status !== "approved") {
    return status === "configured" || status === "verified" ? "pending_verification" : status;
  }
  return status;
}
