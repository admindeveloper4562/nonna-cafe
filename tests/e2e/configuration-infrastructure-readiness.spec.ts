import { expect, test, type Page } from "@playwright/test";

type Readiness = {
  configuration: {
    categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }>;
  };
  providers: Array<{ provider: string; adapterStatus: string; status: string; setupUrl: string }>;
};

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function call(page: Page, path: string, method = "GET", body?: unknown, csrf?: string) {
  return page.evaluate(async ({ path, method, body, csrf }) => {
    const response = await fetch(path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(csrf ? { "X-CSRF-Token": csrf } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json().catch(() => null) as unknown };
  }, { path, method, body, csrf });
}

function syntheticProfile() {
  return {
    displayNameTh: "ร้านสังเคราะห์",
    displayNameEn: "Synthetic restaurant",
    phone: null, email: null, addressTh: null, addressEn: null, directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed", opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null },
    enabledLanguages: ["th", "en"], orderingDeviceLimit: 20, reservationRequestsEnabled: false,
    paymentPolicy: { acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null },
    emailNotificationsEnabled: false, lineNotificationsEnabled: false, privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  };
}

test("configuration readiness uses persisted evidence and exposes external acceptance gates", async ({ page }) => {
  await page.goto("/");
  expect((await login(page, "dev-manager")).status).toBe(201);
  const initial = await call(page, "/api/v1/admin/configuration/readiness");
  expect(initial.status).toBe(200);
  const initialReadiness = initial.body as Readiness;
  expect(initialReadiness.configuration.categories["infrastructure-integrations"]).toEqual({
    status: "configured", revision: null, lastVerifiedAt: null,
  });
  for (const key of ["governance", "dashboards-ipad-cms", "marketing-bi"]) {
    expect(initialReadiness.configuration.categories[key]?.status).toBe("missing");
  }
  expect(initialReadiness.configuration.categories["identity-security-access"].status).toBe("externally_blocked");
  expect(initialReadiness.configuration.categories["backup-continuity-handover"].status).toBe("externally_blocked");
  expect(initialReadiness.providers.map(({ provider, adapterStatus, status }) => ({ provider, adapterStatus, status }))).toEqual([
    { provider: "resend", adapterStatus: "installed", status: "missing" },
    { provider: "line", adapterStatus: "installed", status: "missing" },
  ]);
  expect(initialReadiness.providers.every((provider) => Object.keys(provider).sort().join(",") === "adapterStatus,provider,setupUrl,status")).toBe(true);
  expect(initialReadiness.providers.find((provider) => provider.provider === "resend")?.setupUrl).toBe("https://resend.com/domains");
  expect(initialReadiness.providers.find((provider) => provider.provider === "line")?.setupUrl).toBe("https://developers.line.biz/console/");

  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const draft = await call(page, "/api/v1/admin/restaurant-settings/drafts", "POST", {
    expectedRevision: 0, settings: syntheticProfile(),
  }, owner.body.csrfToken);
  expect(draft.status).toBe(201);
  const revision = (draft.body as { revision: number }).revision;
  for (const action of ["verify", "approve", "publish"]) {
    expect((await call(page, `/api/v1/admin/restaurant-settings/${revision}/${action}`, "POST", { expectedRevision: revision }, owner.body.csrfToken)).status).toBe(200);
  }
  const cmsReadiness = (await call(page, "/api/v1/admin/configuration/readiness")).body as Readiness;
  expect(cmsReadiness.configuration.categories.governance.status).toBe("approved");
  expect(cmsReadiness.configuration.categories["dashboards-ipad-cms"].status).toBe("approved");
  expect(cmsReadiness.configuration.categories["identity-security-access"].status).toBe("externally_blocked");
  expect(cmsReadiness.configuration.categories["backup-continuity-handover"].status).toBe("externally_blocked");
  const publicSettings = (await call(page, "/api/v1/public/restaurant-settings?locale=th")).body as Record<string, unknown>;
  expect(publicSettings).not.toHaveProperty("payment");

  const now = Date.now();
  const slug = `readiness-${now.toString(36)}`;
  const campaign = await call(page, "/api/v1/admin/campaigns", "POST", {
    slug, objective: "Synthetic readiness test", targetAudience: "Synthetic only",
    startAt: new Date(now - 60_000).toISOString(), endAt: new Date(now + 3_600_000).toISOString(),
    budgetSatang: null, offerRedemptionLimit: null, promotionPublicDisplay: false, isSynthetic: true,
    responsibleUserId: null, channels: ["website"],
    translations: [
      { locale: "th-TH", title: "แคมเปญสังเคราะห์", description: "ใช้ทดสอบในเครื่อง", offerTerms: null },
      { locale: "en", title: "Synthetic campaign", description: "Local readiness test", offerTerms: null },
    ],
  }, owner.body.csrfToken);
  expect(campaign.status).toBe(201);
  const campaignId = (campaign.body as { campaign: { id: string } }).campaign.id;
  expect((await call(page, `/api/v1/admin/campaigns/${campaignId}/approve`, "POST", { expectedRevision: 1 }, owner.body.csrfToken)).status).toBe(200);
  expect((await call(page, `/api/v1/admin/campaigns/${campaignId}/activate`, "POST", { expectedRevision: 2 }, owner.body.csrfToken)).status).toBe(200);

  const metricDate = new Date(Date.UTC(2100, 0, 1 + (now % 365))).toISOString().slice(0, 10);
  const metric = await call(page, `/api/v1/admin/metrics/daily/${metricDate}`, "PUT", {
    revenueSatang: 0, guests: 0, transactions: 0, foodRevenueSatang: null, beverageRevenueSatang: null,
    adCostSatang: 0, operatingExpenseSatang: null, valueBasis: "synthetic", sourceType: "manual",
    sourceReference: "Synthetic configuration readiness test", verificationState: "unverified", expectedRevision: 0,
  }, owner.body.csrfToken);
  expect(metric.status).toBe(200);
  expect((await call(page, `/api/v1/admin/metrics/daily/${metricDate}/approve`, "POST", { expectedRevision: 1 }, owner.body.csrfToken)).status).toBe(200);

  const finalReadiness = (await call(page, "/api/v1/admin/configuration/readiness")).body as Readiness;
  expect(finalReadiness.configuration.categories["marketing-bi"].status).toBe("configured");
  expect(finalReadiness.providers.map(({ provider, adapterStatus, status }) => ({ provider, adapterStatus, status }))).toEqual([
    { provider: "resend", adapterStatus: "installed", status: "missing" },
    { provider: "line", adapterStatus: "installed", status: "missing" },
  ]);

  await page.goto("/admin/");
  const systemHealthButton = page.getByRole("button", { name: "System Health", exact: true });
  await expect(systemHealthButton).toBeVisible();
  await systemHealthButton.click();
  await expect(page.getByRole("heading", { name: "System Health" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ความพร้อมและการเปิดใช้งานโมดูล" })).toBeVisible();
  const publicWebsite = page.getByTestId("runtime-module-public_website");
  await expect(publicWebsite).toContainText("Implementation: source present");
  await expect(publicWebsite).toContainText("Source evidence: src/modules/public-api.ts, apps/web/src/App.tsx");
  await expect(publicWebsite).toContainText("Technical qualification: not verified against exact candidate checks");
  await expect(publicWebsite).toContainText("Activation: requested yes · authorized yes · effective yes");
  const billing = page.getByTestId("runtime-module-billing");
  await expect(billing).toContainText("activation_control_not_configured");
  await expect(billing.getByRole("button")).toHaveCount(0);
});
