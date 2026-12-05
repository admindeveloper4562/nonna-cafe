import { describe, expect, it } from "vitest";
import {
  evaluateRuntimePolicy,
  authEmailLiveDeliveryAuthorized,
  productionOperationAuthorized,
  productionOwnerAccessAuthorized,
  productionOwnerBootstrapAuthorized,
  productionOwnerBootstrapEmailAuthorized,
  isolatedTestOperationAuthorized,
  isolatedSyntheticOperationAuthorized,
  isolatedOwnerBootstrapEmailSinkAuthorized,
  protectedAuthRuntimeEnabled,
  protectedEmployeePhotoWriteAuthorized,
  publicContentServingAuthorized,
  readyForRequests,
} from "../../src/runtime/environment-policy";
import { MODULE_REGISTRY, moduleActivationRequestedWithDependencies, moduleRegistryCycles, runtimeModules, validateModuleActivation } from "../../src/runtime/module-registry";

describe("runtime environment policy", () => {
  it("keeps development synthetic, local, and operational", () => {
    const env = { APP_ENV: "development", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "synthetic", RESOURCE_SCOPE: "local",
      DEV_AUTH_ENABLED: "true", DB: {} };
    expect(evaluateRuntimePolicy(env).state).toBe("ready");
    expect(readyForRequests(env, true)).toBe(true);
    expect(protectedAuthRuntimeEnabled(env)).toBe(false);
  });

  it("requires every production operation approval and actual data provenance", () => {
    const base = {
      APP_ENV: "production", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production", DEV_AUTH_ENABLED: "false",
      PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true", PRODUCTION_OPERATION_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true", PRODUCTION_RELEASE_APPROVED: "true",
      PROTECTED_OWNER_EMAIL: "owner@example.invalid",
      DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    };
    expect(protectedAuthRuntimeEnabled({ ...base, PRODUCTION_RELEASE_APPROVED: "false" })).toBe(true);
    expect(productionOperationAuthorized({ ...base, PRODUCTION_RELEASE_APPROVED: "false" })).toBe(false);
    const requestedActualFulfillmentWithoutRelease = { ...base, PRODUCTION_OPERATION_ENABLED: "false",
      PROTECTED_ACTUAL_FULFILLMENT_ENABLED: "true" };
    expect(evaluateRuntimePolicy(requestedActualFulfillmentWithoutRelease).issues)
      .toContain("activation.protected_operation_blocked");
    expect(protectedAuthRuntimeEnabled({ ...base, DATA_PROVENANCE: "synthetic" })).toBe(false);
    expect(protectedAuthRuntimeEnabled(base)).toBe(true);
    expect(readyForRequests(base, false)).toBe(false);
    expect(readyForRequests(base, true)).toBe(true);
  });

  it("separates authorized owner setup from release-authorized operation", () => {
    const ownerSetup = {
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PROTECTED_OWNER_EMAIL: "owner@example.invalid",
      DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    };
    expect(productionOwnerAccessAuthorized(ownerSetup)).toBe(true);
    expect(protectedAuthRuntimeEnabled(ownerSetup)).toBe(true);
    expect(productionOperationAuthorized(ownerSetup)).toBe(false);
    expect(readyForRequests(ownerSetup, true)).toBe(false);
    expect(protectedAuthRuntimeEnabled({ ...ownerSetup, PRODUCTION_OWNER_ACCESS_APPROVED: "false" })).toBe(false);
  });

  it("keeps owner access available while maintenance disables production operation", () => {
    const maintenance = {
      APP_ENV: "production", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PROTECTED_OWNER_EMAIL: "owner@example.invalid", DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    };
    expect(productionOwnerAccessAuthorized(maintenance)).toBe(true);
    expect(protectedAuthRuntimeEnabled(maintenance)).toBe(true);
    expect(productionOperationAuthorized(maintenance)).toBe(false);
    expect(evaluateRuntimePolicy(maintenance)).toMatchObject({
      lifecycle: "maintenance", state: "maintenance", productionOperationAuthorized: false, publicContentAuthorized: false,
    });
  });

  it("requires disposable scope and explicit isolated test mode for production-equivalent fixtures", () => {
    const isolatedTest = {
      APP_ENV: "test", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
      TEST_RESOURCE_SCOPE: "disposable", DEV_AUTH_ENABLED: "false", DB: {},
    };
    expect(evaluateRuntimePolicy(isolatedTest).issues).toContain("resources.test_scope_not_disposable");
    expect(evaluateRuntimePolicy(isolatedTest, { executionMode: "isolated_test" }).issues).not.toContain("resources.test_scope_not_disposable");
    expect(evaluateRuntimePolicy({ ...isolatedTest, RESOURCE_SCOPE: "production" }, { executionMode: "isolated_test" }).issues)
      .toContain("resources.test_scope_not_disposable");
  });

  it("rejects fulfillment and table-operation flags without their runtime prerequisites", () => {
    const staging = {
      APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true",
      PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_ZONE_LAYOUT_ENABLED: "true",
      PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED: "true", PROTECTED_STAFF_ORDERING_ENABLED: "true",
      PROTECTED_ACTUAL_KITCHEN_ENABLED: "true", PROTECTED_SERVICE_DAYS_ENABLED: "true",
      PROTECTED_ACTUAL_FULFILLMENT_ENABLED: "true", DB: {},
    };
    expect(evaluateRuntimePolicy(staging).issues).not.toContain("activation.actual_fulfillment_dependency_missing");
    expect(evaluateRuntimePolicy({ ...staging, PROTECTED_SERVICE_DAYS_ENABLED: "false" }).issues)
      .toContain("activation.actual_fulfillment_dependency_missing");
    expect(evaluateRuntimePolicy({ ...staging, PROTECTED_ZONE_LAYOUT_ENABLED: "false", PROTECTED_ACTUAL_FULFILLMENT_ENABLED: "false" }).issues)
      .toContain("activation.actual_table_operations_requires_floor_layout");
  });

  it("permits protected operations only inside the explicit disposable test scope", () => {
    const testRuntime = {
      APP_ENV: "test", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
      TEST_RESOURCE_SCOPE: "disposable", TEST_OPERATION_ENABLED: "true", TEST_PUBLIC_CONTENT_ENABLED: "true",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_OWNER_EMAIL: "owner@example.invalid", DB: {},
    };
    expect(protectedAuthRuntimeEnabled(testRuntime)).toBe(true);
    expect(isolatedTestOperationAuthorized(testRuntime)).toBe(true);
    expect(evaluateRuntimePolicy(testRuntime, { executionMode: "isolated_test" }).publicContentAuthorized).toBe(true);
    expect(isolatedTestOperationAuthorized({ ...testRuntime, RESOURCE_SCOPE: "production" })).toBe(false);
    expect(isolatedTestOperationAuthorized({ ...testRuntime, DEV_AUTH_ENABLED: "true" })).toBe(false);
    expect(evaluateRuntimePolicy(testRuntime, { executionMode: "isolated_test" }).productionOperationAuthorized).toBe(false);
  });

  it("keeps the owner verification sink inside a fresh isolated bootstrap-only runtime", () => {
    const isolatedBootstrap = {
      APP_ENV: "test", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
      TEST_RESOURCE_SCOPE: "disposable", TEST_AUTH_EMAIL_SINK_ENABLED: "true", TEST_OPERATION_ENABLED: "false",
      TEST_PUBLIC_CONTENT_ENABLED: "false", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
      PROTECTED_CMS_ENABLED: "true", PROTECTED_OWNER_EMAIL: "owner@example.test", DB: {},
    };
    expect(isolatedOwnerBootstrapEmailSinkAuthorized(isolatedBootstrap)).toBe(true);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, APP_LIFECYCLE: "operational" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, RESOURCE_SCOPE: "production" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, DEV_AUTH_ENABLED: "true" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, TEST_OPERATION_ENABLED: "true" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, AUTH_EMAIL_LIVE_ENABLED: "true" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, PROTECTED_ACTUAL_FULFILLMENT_ENABLED: "true" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, RESEND_API_KEY: "must-not-be-present" })).toBe(false);
    expect(isolatedOwnerBootstrapEmailSinkAuthorized({ ...isolatedBootstrap, DB: undefined })).toBe(false);
    expect(evaluateRuntimePolicy({ ...isolatedBootstrap, APP_ENV: "production" }).issues)
      .toContain("configuration.test_flags_outside_test");
  });

  it("permits synthetic scheduled work only in disposable test scope with both auth modes closed", () => {
    const syntheticRuntime = {
      APP_ENV: "test", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "synthetic", RESOURCE_SCOPE: "disposable",
      TEST_RESOURCE_SCOPE: "disposable", TEST_OPERATION_ENABLED: "true",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false", DB: {},
    };
    expect(isolatedSyntheticOperationAuthorized(syntheticRuntime)).toBe(true);
    expect(isolatedSyntheticOperationAuthorized({ ...syntheticRuntime, DATA_PROVENANCE: "actual" })).toBe(false);
    expect(isolatedSyntheticOperationAuthorized({ ...syntheticRuntime, RESOURCE_SCOPE: "production" })).toBe(false);
    expect(isolatedSyntheticOperationAuthorized({ ...syntheticRuntime, DEV_AUTH_ENABLED: "true" })).toBe(false);
    expect(isolatedSyntheticOperationAuthorized({ ...syntheticRuntime, PROTECTED_AUTH_ENABLED: "true" })).toBe(false);
  });

  it("reports missing production bindings and never returns secret values", () => {
    const report = evaluateRuntimePolicy({ APP_ENV: "production", DEV_AUTH_ENABLED: "true", DATA_PROVENANCE: "synthetic",
      RESEND_API_KEY: "private-test-value", LINE_CHANNEL_ACCESS_TOKEN: "private-test-value" });
    expect(report.state).toBe("blocked");
    expect(report.issues).toContain("authentication.development_must_be_disabled");
    expect(report.issues).toContain("binding.database_missing");
    expect(JSON.stringify(report)).not.toContain("private-test-value");
    expect(report.providers).toEqual({
      authEmail: { deliveryRequested: false, liveDeliveryAuthorized: false },
      resend: { credentialConfigured: true, deliveryRequested: false, liveDeliveryAuthorized: false },
      line: { credentialConfigured: true, deliveryRequested: false, liveDeliveryAuthorized: false },
      systemNotifications: { deliveryRequested: false, liveDeliveryAuthorized: false,
        recipientConfigured: false, applicationBaseUrlConfigured: false },
    });
  });

  it("serves production content only from a fully valid, explicitly approved configuration", () => {
    const publishable = {
      APP_ENV: "production", APP_LIFECYCLE: "configured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PRODUCTION_PUBLIC_CONTENT_ENABLED: "true", PRODUCTION_PUBLIC_CONTENT_APPROVED: "true",
      PUBLIC_CONTENT_ENABLED: "true", PUBLIC_ORIGIN: "https://nonnacafe.cc.cd", DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    };
    expect(publicContentServingAuthorized(publishable)).toBe(true);
    expect(publicContentServingAuthorized({ ...publishable, APP_LIFECYCLE: "configurd" })).toBe(false);
    expect(publicContentServingAuthorized({ ...publishable, PRODUCTION_PUBLIC_CONTENT_APPROVED: "false" })).toBe(false);
  });

  it("separates first-owner bootstrap approval from separately approved live email delivery", () => {
    const bootstrap = {
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PROTECTED_OWNER_EMAIL: "owner@example.invalid", DB: {},
    };
    expect(productionOwnerBootstrapAuthorized(bootstrap)).toBe(true);
    expect(productionOwnerBootstrapEmailAuthorized(bootstrap)).toBe(false);
    expect(authEmailLiveDeliveryAuthorized(bootstrap)).toBe(false);
    const approvedDelivery = {
      ...bootstrap, AUTH_EMAIL_LIVE_ENABLED: "true", RESEND_DELIVERY_ENABLED: "true",
      RESEND_LIVE_DELIVERY_APPROVED: "true", RESEND_API_KEY: "isolated-placeholder",
      RESEND_REPLY_TO: "owner@example.invalid",
    };
    expect(productionOwnerBootstrapEmailAuthorized(approvedDelivery)).toBe(true);
    expect(authEmailLiveDeliveryAuthorized(approvedDelivery)).toBe(true);
    expect(productionOwnerBootstrapEmailAuthorized({ ...approvedDelivery, APP_LIFECYCLE: "operational" })).toBe(false);
  });

  it("requires an active employee roster, private storage, privacy approval, and operational approval for photo writes", () => {
    const operational = {
      APP_ENV: "production", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PRODUCTION_OPERATION_ENABLED: "true", PRODUCTION_RELEASE_APPROVED: "true", PROTECTED_OWNER_EMAIL: "owner@example.invalid",
      PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED: "true",
      PRIVACY_POLICY_APPROVED: "true", DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    };
    expect(protectedEmployeePhotoWriteAuthorized(operational)).toBe(true);
    expect(protectedEmployeePhotoWriteAuthorized({ ...operational, PROTECTED_EMPLOYEE_ROSTER_ENABLED: "false" })).toBe(false);
    expect(protectedEmployeePhotoWriteAuthorized({ ...operational, PRIVATE_MEDIA: undefined })).toBe(false);
    expect(protectedEmployeePhotoWriteAuthorized({ ...operational, PRIVACY_POLICY_APPROVED: "false" })).toBe(false);
    expect(protectedEmployeePhotoWriteAuthorized({ ...operational, PRODUCTION_RELEASE_APPROVED: "false" })).toBe(false);
  });
});

describe("module activation dependencies", () => {
  it("rejects activation without required module dependencies", () => {
    expect(validateModuleActivation(["billing"]).problems).toContain("module.dependency_missing:billing:service_day");
    expect(validateModuleActivation(["fulfillment"]).problems).toContain("module.dependency_missing:fulfillment:service_day");
    expect(moduleRegistryCycles()).toEqual([]);
    expect(MODULE_REGISTRY).toHaveLength(19);
  });

  it("requires every transitive runtime activation before an operational module can execute", () => {
    const env = {
      APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
      PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true", PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true",
      PROTECTED_ZONE_LAYOUT_ENABLED: "true", PROTECTED_STAFF_ORDERING_ENABLED: "true",
      PROTECTED_ACTUAL_KITCHEN_ENABLED: "true", PROTECTED_SERVICE_DAYS_ENABLED: "false",
      PROTECTED_ACTUAL_FULFILLMENT_ENABLED: "true",
    };
    expect(moduleActivationRequestedWithDependencies(env, "staff_ordering")).toBe(false);
    expect(moduleActivationRequestedWithDependencies({ ...env, PROTECTED_SERVICE_DAYS_ENABLED: "true" }, "staff_ordering")).toBe(true);
    expect(moduleActivationRequestedWithDependencies(env, "fulfillment")).toBe(false);
    expect(moduleActivationRequestedWithDependencies({ ...env, PROTECTED_SERVICE_DAYS_ENABLED: "true" }, "fulfillment")).toBe(true);
  });

  it("does not expose an activation state for modules without an approved runtime flag", () => {
    const modules = runtimeModules({ APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false" });
    expect(modules.find(({ id }) => id === "billing")).toMatchObject({
      state: "not_configurable", activation: { requested: false, authorized: false, effective: false },
      blockers: expect.arrayContaining(["identity", "staff_ordering", "service_day", "activation_control_not_configured"]),
    });
    expect(modules.find(({ id }) => id === "identity")?.state).toBe("disabled");
  });

  it("separates implementation, qualification, request, authorization, and effective module state", () => {
    const localWebsite = runtimeModules({
      APP_ENV: "development", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "synthetic", RESOURCE_SCOPE: "local",
      DEV_AUTH_ENABLED: "true", PUBLIC_CONTENT_ENABLED: "true", DB: {}, MEDIA: {},
    }).find(({ id }) => id === "public_website");
    expect(localWebsite).toMatchObject({
      state: "enabled", implementationAvailability: "source_present", qualification: "unverified",
      activation: { requested: true, authorized: true, effective: true },
    });

    const requestedButBlocked = runtimeModules({
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PRODUCTION_PUBLIC_CONTENT_ENABLED: "true",
    }).find(({ id }) => id === "public_website");
    expect(requestedButBlocked).toMatchObject({
      state: "blocked", implementationAvailability: "source_present", qualification: "unverified",
      activation: { requested: true, authorized: false, effective: false },
    });
    expect(requestedButBlocked?.blockers).toContain("activation.operation_gate");
  });

  it("keeps staff, service-day, photo, and fulfillment readiness tied to role and storage evidence", () => {
    const production = {
      APP_ENV: "production", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PRODUCTION_OPERATION_ENABLED: "true", PRODUCTION_RELEASE_APPROVED: "true", PROTECTED_OWNER_EMAIL: "owner@example.invalid",
      PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED: "true",
      PROTECTED_PRIVACY_ENABLED: "true", PROTECTED_STAFF_ORDERING_ENABLED: "true", PROTECTED_SERVICE_DAYS_ENABLED: "true",
      PRIVACY_POLICY_APPROVED: "true", DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    };
    const categories = {
      "role-capabilities": { status: "missing" as const },
      "staff-ordering-roles": { status: "missing" as const },
      "fulfillment-roles": { status: "missing" as const },
    };
    const modules = runtimeModules(production, "worker", true, [], categories);
    const byId = new Map(modules.map((module) => [module.id, module]));
    const employees = byId.get("employees")!;
    expect(employees.authorizationRequirements.find(({ activationFlag }) => activationFlag === "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED"))
      .toMatchObject({ capability: "employees:write", roles: ["owner", "manager"], status: "blocked" });
    expect(employees.authorizationRequirements.find(({ activationFlag }) => activationFlag === "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED")?.blockers)
      .toContain("configuration.role_capabilities:missing");
    expect(byId.get("staff_ordering")?.authorizationRequirements[0]).toMatchObject({
      capability: "dining:write", roles: ["owner", "manager", "staff"], status: "blocked",
      blockers: ["configuration.staff_ordering_roles:missing"],
    });
    expect(byId.get("service_day")?.authorizationRequirements[0]).toMatchObject({
      capability: "service-days:manage", roles: ["owner", "manager"], status: "blocked",
    });
    expect(byId.get("fulfillment")?.configurationReadiness).toContainEqual({ requirement: "fulfillment_roles", status: "missing" });
    expect(byId.get("floor_operations")?.authorizationRequirements.find(({ activationFlag }) => activationFlag === "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED"))
      .toMatchObject({ capability: "tables:clean", status: "disabled" });
  });
});
