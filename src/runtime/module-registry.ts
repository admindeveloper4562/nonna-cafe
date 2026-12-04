import {
  productionOperationAuthorized,
  isolatedTestOperationAuthorized,
  protectedAuthRuntimeEnabled,
  evaluateRuntimePolicy,
  type RuntimeEnvironment,
} from "./environment-policy";

export const MODULE_REGISTRY = [
  { id: "public_website", title: "Public website", dependencies: [], configurationRequirements: ["business_profile", "published_pages", "approved_media"], activationFlag: "PRODUCTION_PUBLIC_CONTENT_ENABLED", scope: "operation" },
  { id: "identity", title: "Protected identity", dependencies: [], configurationRequirements: ["verified_owner_identity", "security_review"], activationFlag: "PROTECTED_AUTH_ENABLED", scope: "owner" },
  { id: "cms", title: "Owner CMS", dependencies: ["identity"], configurationRequirements: ["revisioned_settings", "owner_capabilities"], activationFlag: "PROTECTED_CMS_ENABLED", scope: "owner" },
  { id: "employees", title: "Employees", dependencies: ["identity"], configurationRequirements: ["employee_roster", "role_capabilities"], activationFlag: "PROTECTED_EMPLOYEE_ROSTER_ENABLED", scope: "owner" },
  { id: "reservations", title: "Reservations", dependencies: ["cms"], configurationRequirements: ["reservation_policy", "capacity"], activationFlag: null, scope: "operation" },
  { id: "floor_operations", title: "Floor operations", dependencies: ["employees", "cms"], configurationRequirements: ["zones", "tables", "table_combinations"], activationFlag: null, scope: "operation" },
  { id: "guest_ordering", title: "Guest ordering", dependencies: ["floor_operations", "public_website"], configurationRequirements: ["occupied_table_qr", "published_menu", "device_limit"], activationFlag: "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", scope: "operation" },
  { id: "staff_ordering", title: "Staff ordering", dependencies: ["floor_operations"], configurationRequirements: ["staff_order_policy", "published_menu"], activationFlag: null, scope: "operation" },
  { id: "kitchen", title: "Kitchen", dependencies: ["staff_ordering"], configurationRequirements: ["food_stations", "preparation_times"], activationFlag: "PROTECTED_ACTUAL_KITCHEN_ENABLED", scope: "operation" },
  { id: "beverages", title: "Beverages", dependencies: ["staff_ordering"], configurationRequirements: ["beverage_stations", "preparation_times"], activationFlag: null, scope: "operation" },
  { id: "fulfillment", title: "Fulfillment and cleaning", dependencies: ["floor_operations", "kitchen"], configurationRequirements: ["fulfillment_roles", "cleaning_policy"], activationFlag: null, scope: "operation" },
  { id: "service_day", title: "Service day", dependencies: ["floor_operations"], configurationRequirements: ["service_day_policy", "bangkok_timezone"], activationFlag: null, scope: "operation" },
  { id: "billing", title: "Billing and settlement", dependencies: ["service_day"], configurationRequirements: ["payment_policy", "receipt_identity"], activationFlag: null, scope: "operation" },
  { id: "evidence", title: "Payment evidence", dependencies: ["billing", "identity"], configurationRequirements: ["evidence_retention_policy", "private_media"], activationFlag: null, scope: "operation" },
  { id: "marketing", title: "Marketing", dependencies: ["cms"], configurationRequirements: ["campaign_policy", "approved_media"], activationFlag: null, scope: "operation" },
  { id: "business_intelligence", title: "Business intelligence", dependencies: ["billing", "service_day"], configurationRequirements: ["settlement_ledger", "reporting_preferences"], activationFlag: null, scope: "operation" },
  { id: "notifications", title: "Notifications", dependencies: ["identity"], configurationRequirements: ["provider_secret", "approved_recipient"], activationFlag: null, scope: "provider" },
  { id: "privacy", title: "Privacy", dependencies: ["identity"], configurationRequirements: ["approved_notice", "retention_policy", "legal_holds"], activationFlag: "PROTECTED_PRIVACY_ENABLED", scope: "operation" },
  { id: "recovery", title: "Backup and recovery", dependencies: ["service_day", "billing"], configurationRequirements: ["backup_binding", "provider_restore_evidence"], activationFlag: null, scope: "provider" },
] as const;

export type ModuleId = typeof MODULE_REGISTRY[number]["id"];
export type ModuleState = "enabled" | "disabled" | "blocked" | "not_configurable";
export type ModuleImplementationAvailability = "source_present" | "partial" | "not_started" | "unassessed";
export type ModuleQualification = "unverified";

export function validateModuleActivation(enabledIds: readonly string[]) {
  const enabledSet = new Set(enabledIds);
  const definitions = new Map<string, (typeof MODULE_REGISTRY)[number]>(MODULE_REGISTRY.map((module) => [module.id, module]));
  const problems: string[] = [];
  for (const id of enabledSet) {
    const module = definitions.get(id);
    if (!module) {
      problems.push(`module.unknown:${id}`);
      continue;
    }
    for (const dependency of module.dependencies) {
      if (!enabledSet.has(dependency)) problems.push(`module.dependency_missing:${id}:${dependency}`);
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

export function runtimeModules(env: RuntimeEnvironment) {
  const policy = evaluateRuntimePolicy(env);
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
            || (env.APP_ENV !== "production" && env.APP_ENV !== "test")
            || (env.APP_ENV === "test" && isolatedTestOperationAuthorized(env))
          : false);
    const blocker = module.activationFlag === null ? "activation_control_not_configured"
      : !authorized ? `activation.${module.scope}_gate` : null;
    activation.set(module.id, { requested, authorized, blocker });
  }
  const enabledModules = new Set([...activation.entries()]
    .filter(([, state]) => state.requested && state.authorized)
    .map(([id]) => id));

  return MODULE_REGISTRY.map((module) => {
    const gate = activation.get(module.id);
    const blockers: string[] = module.dependencies.filter((dependency) => !enabledModules.has(dependency));
    if (gate?.blocker) {
      if (gate.blocker === "activation_control_not_configured") blockers.push(gate.blocker);
      else blockers.unshift(gate.blocker);
    }
    const state: ModuleState = !module.activationFlag
      ? "not_configurable"
      : !gate?.requested ? "disabled"
      : blockers.length ? "blocked" : "enabled";
    return {
      id: module.id,
      title: module.title,
      state,
      implementationAvailability: "unassessed" satisfies ModuleImplementationAvailability,
      qualification: "unverified" satisfies ModuleQualification,
      activation: {
        requested: gate?.requested ?? false,
        authorized: gate?.authorized ?? false,
        effective: state === "enabled",
      },
      dependencies: [...module.dependencies],
      configurationRequirements: [...module.configurationRequirements],
      blockers,
    };
  });
}
