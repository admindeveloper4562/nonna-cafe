/** Simulates actual-provenance records inside a disposable production-equivalent test scope. */
export function isolatedActualTestEnv(base: Record<string, unknown> = {}): Env {
  return {
    ...base,
    APP_ENV: "test",
    APP_LIFECYCLE: "operational",
    DATA_PROVENANCE: "actual",
    RESOURCE_SCOPE: "disposable",
    TEST_RESOURCE_SCOPE: "disposable",
    TEST_OPERATION_ENABLED: "true",
    TEST_PUBLIC_CONTENT_ENABLED: "true",
    DEV_AUTH_ENABLED: "false",
    PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true",
    PROTECTED_OWNER_EMAIL: "owner@example.test",
    PUBLIC_ORIGIN: "https://nonna.example.test",
  } as unknown as Env;
}
