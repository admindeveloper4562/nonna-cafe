import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

const isolatedOwnerSetup = process.env.NONNA_E2E === "true" && process.env.NONNA_E2E_OWNER_SETUP === "true";

export default defineConfig({
  define: {
    "import.meta.env.VITE_NONNA_E2E_PROTECTED_AUTH_UI": JSON.stringify(isolatedOwnerSetup ? "true" : "false"),
  },
  plugins: [react(), tailwindcss(), cloudflare({
    viteEnvironment: { name: "worker" },
    persistState: process.env.NONNA_E2E === "true" ? { path: ".local/e2e-state" } : true,
    ...(isolatedOwnerSetup ? { config: (config) => ({
      vars: {
        ...(config.vars ?? {}),
        APP_ENV: "test",
        APP_LIFECYCLE: "unconfigured",
        DATA_PROVENANCE: "actual",
        RESOURCE_SCOPE: "disposable",
        TEST_RESOURCE_SCOPE: "disposable",
        TEST_OPERATION_ENABLED: "false",
        TEST_PUBLIC_CONTENT_ENABLED: "false",
        TEST_AUTH_EMAIL_SINK_ENABLED: "true",
        DEV_AUTH_ENABLED: "false",
        PROTECTED_AUTH_ENABLED: "true",
        PROTECTED_CMS_ENABLED: "true",
        PROTECTED_OWNER_EMAIL: "owner@example.test",
        PRODUCTION_AUTH_ENABLED: "false",
        PRODUCTION_OWNER_ACCESS_APPROVED: "false",
        PRODUCTION_OPERATION_ENABLED: "false",
        PRODUCTION_PUBLIC_CONTENT_ENABLED: "false",
        PRODUCTION_PUBLIC_CONTENT_APPROVED: "false",
        PRODUCTION_SECURITY_REVIEW_APPROVED: "false",
        PRODUCTION_RELEASE_APPROVED: "false",
        AUTH_EMAIL_LIVE_ENABLED: "false",
        RESEND_DELIVERY_ENABLED: "false",
        RESEND_LIVE_DELIVERY_APPROVED: "false",
        LINE_DELIVERY_ENABLED: "false",
        LINE_LIVE_DELIVERY_APPROVED: "false",
        SYSTEM_NOTIFICATION_DELIVERY_ENABLED: "false",
        RESERVATION_EMAIL_DELIVERY_ENABLED: "false",
        RESERVATIONS_ENABLED: "false",
        MEDIA_PUBLISHING_ENABLED: "false",
        PUBLIC_CONTENT_ENABLED: "false",
        PRIVACY_POLICY_APPROVED: "false",
        PROTECTED_PRIVACY_ENABLED: "false",
        PROTECTED_EMPLOYEE_ROSTER_ENABLED: "false",
        PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED: "false",
        PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED: "false",
        PROTECTED_STAFF_ORDERING_ENABLED: "false",
        PROTECTED_SERVICE_DAYS_ENABLED: "false",
        PROTECTED_ACTUAL_RESERVATIONS_ENABLED: "false",
        PROTECTED_ACTUAL_ARRIVALS_ENABLED: "false",
        PROTECTED_ZONE_LAYOUT_ENABLED: "false",
        PROTECTED_ACTUAL_REPORTING_ENABLED: "false",
        PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED: "false",
        PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: "false",
        PROTECTED_ACTUAL_KITCHEN_ENABLED: "false",
      },
    }) } : {}),
  })],
});
