import { describe, expect, it } from "vitest";
import {
  evaluateRuntimePolicy,
  productionOperationAuthorized,
  productionOwnerAccessAuthorized,
  isolatedTestOperationAuthorized,
  protectedAuthRuntimeEnabled,
  readyForRequests,
} from "../../src/runtime/environment-policy";
import { MODULE_REGISTRY, moduleRegistryCycles, runtimeModules, validateModuleActivation } from "../../src/runtime/module-registry";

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

  it("reports missing production bindings and never returns secret values", () => {
    const report = evaluateRuntimePolicy({ APP_ENV: "production", DEV_AUTH_ENABLED: "true", DATA_PROVENANCE: "synthetic",
      RESEND_API_KEY: "private-test-value", LINE_CHANNEL_ACCESS_TOKEN: "private-test-value" });
    expect(report.state).toBe("blocked");
    expect(report.issues).toContain("authentication.development_must_be_disabled");
    expect(report.issues).toContain("binding.database_missing");
    expect(JSON.stringify(report)).not.toContain("private-test-value");
    expect(report.providers).toEqual({
      resend: { credentialConfigured: true, deliveryRequested: false, liveDeliveryAuthorized: false },
      line: { credentialConfigured: true, deliveryRequested: false, liveDeliveryAuthorized: false },
    });
  });
});

describe("module activation dependencies", () => {
  it("rejects activation without required module dependencies", () => {
    expect(validateModuleActivation(["billing"]).problems).toContain("module.dependency_missing:billing:service_day");
    expect(moduleRegistryCycles()).toEqual([]);
    expect(MODULE_REGISTRY).toHaveLength(19);
  });

  it("does not expose an activation state for modules without an approved runtime flag", () => {
    const modules = runtimeModules({ APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false" });
    expect(modules.find(({ id }) => id === "billing")).toMatchObject({
      state: "not_configurable", activation: { requested: false, authorized: false, effective: false },
      blockers: ["service_day", "activation_control_not_configured"],
    });
    expect(modules.find(({ id }) => id === "identity")?.state).toBe("disabled");
  });

  it("separates implementation, qualification, request, authorization, and effective module state", () => {
    const localWebsite = runtimeModules({
      APP_ENV: "development", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "synthetic", RESOURCE_SCOPE: "local",
      DEV_AUTH_ENABLED: "true", PUBLIC_CONTENT_ENABLED: "true",
    }).find(({ id }) => id === "public_website");
    expect(localWebsite).toMatchObject({
      state: "enabled", implementationAvailability: "unassessed", qualification: "unverified",
      activation: { requested: true, authorized: true, effective: true },
    });

    const requestedButBlocked = runtimeModules({
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PRODUCTION_PUBLIC_CONTENT_ENABLED: "true",
    }).find(({ id }) => id === "public_website");
    expect(requestedButBlocked).toMatchObject({
      state: "blocked", implementationAvailability: "unassessed", qualification: "unverified",
      activation: { requested: true, authorized: false, effective: false },
    });
    expect(requestedButBlocked?.blockers).toContain("activation.operation_gate");
  });
});
